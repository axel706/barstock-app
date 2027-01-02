(() => {
  async function getClient(){
    if (!window.BarStockSupabase?.getClient) {
      throw new Error('Supabase client not available');
    }
    return window.BarStockSupabase.getClient();
  }

  // { <location_id>: { bar, house } }, {} si no hay nada dicho, o null si no
  // se pudo saber: entonces no tiene BarStock donde lo dice su cuenta
  // (sin_bar) o donde no lo tenía lo último que supo este teléfono: sólo una
  // lectura buena se lo devuelve.
  async function leerLados(client, userId){
    try {
      const { data, error } = await client.from('user_location_sides').select('location_id, bar, house').eq('user_id', userId);
      // Sólo si no existe: un "schema cache" a secas es Supabase fallando un
      // momento, y aquí se habría guardado que tiene BarStock.
      if (error) return /^(42P01|PGRST205)$/.test(String(error.code || '')) || /Could not find the table/.test(String(error.message || '')) ? {} : null;
      return Object.fromEntries((data || []).map(f => [f.location_id, f]));
    } catch (e) { return null; }
  }

  async function getAllowedLocations(){
    const client = await getClient();

    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData?.user) {
      throw userError || new Error('User not logged in');
    }

    const userId = userData.user.id;

    // BarStock, HouStock o los dos, por locación (acceso.js, migración 077).
    // Aparte y en paralelo: sin la tabla, o si falla, todo sigue como antes.
    const lados = leerLados(client, userId);
    const { data, error } = await client
      .from('user_location_access')
      .select(`
        role,
        account_id,
        location_id,
        locations ( * )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (error) throw error;

    // Una locación archivada (Settings › Locations, migración 048) no sale
    // en el selector: nada se borró, sólo se esconde. Se pide `*` y no
    // archived_at por su nombre: sin la 048 corrida, nombrar la columna
    // hacía fallar la lectura y nadie podía elegir locación.
    const L = await lados, A = window.BarStockAcceso;
    const sin = ((userData.user.app_metadata || {}).sin_bar) || [];
    const ladoDe = (id) => (L ? L[id] : { bar: sin.indexOf(id) < 0 && !(A && A.sinBar(id)), house: A ? A.de(id).house : null }) || { bar: true, house: null };
    const lista = (data || []).filter(row => !(row.locations && row.locations.archived_at)).map(row => ({
      role: row.role,
      bar: ladoDe(row.location_id).bar !== false,
      house: ladoDe(row.location_id).house ?? null,
      accountId: row.account_id,
      locationId: row.location_id,
      name: row.locations?.name || '',
      weeklyResetAt: row.locations?.weekly_reset_at || null,
      // La pantalla de cambiar de locación (2026-12-02) sólo lee Toast de
      // las que lo tienen: sin esto, a Harvest le preguntaría por nada.
      toastRestaurantGuid: row.locations?.toast_restaurant_guid || null
    })).filter(location => location.name);
    if (A) A.guardar(userId, lista);
    return lista;
  }

  function getActiveLocationName(){
    return localStorage.getItem('barstock.activeLocationName')
      || window.BARSTOCK_CONFIG?.LOCATION_NAME
      || 'The Crown Tavern';
  }

  function setActiveLocationName(name){
    if (!name) return;

    // ── La marca para la cortina ─────────────────────────────────────
    //
    // Cambiar de locación recarga la página entera, y al recargar la
    // pantalla de entrada se pinta desde el primer fotograma a propósito
    // (ver el comentario largo en styles/auth.css). Resultado: dos
    // segundos de login cada vez que cambias de bar, aunque tu sesión
    // esté perfectamente viva.
    //
    // En ESTE instante sí sabemos que hay sesión. Lo que falta es que
    // ese dato sobreviva al reload, y para eso sirve la marca: el script
    // en línea del <head> la lee antes de que se pinte nada y pone la
    // cortina por encima del login.
    //
    // Va aquí y no en quien llama porque por esta función pasan los tres
    // caminos: la hoja del móvil, el selector del escritorio y el paso
    // de locación del login. Uno solo.
    //
    // sessionStorage y no localStorage: si algo sale mal, la marca muere
    // al cerrar la pestaña en vez de dejar una cortina fantasma para
    // siempre.
    try { sessionStorage.setItem('barstock.switchingTo', name); } catch (e) {}
    // Y el logo de esa locación, para la cortina "Opening …" (4f). Se
    // guarda la RUTA ya resuelta y no se repite la regla: la cortina se
    // pinta en el primer fotograma, mucho antes de que cargue
    // mobile-locations.js, y la regla de qué logo es de quién vive allí.
    try {
      var lg = window.BarStockMobileLocations && BarStockMobileLocations.logo ? BarStockMobileLocations.logo(name) : null;
      if (lg) sessionStorage.setItem('barstock.switchingLogo', lg); else sessionStorage.removeItem('barstock.switchingLogo');
    } catch (e) {}

    // La página vieja sube y no guarda su scroll ANTES de recargar
    // (Axel, 2026-12-03, en video: el Home de la locación nueva salía
    // bajado aun estando arriba al tocar la píldora). En la pantalla de
    // locaciones, cuando su lista no tiene a dónde rodar, iOS rueda el
    // Home escondido de detrás, y la recarga se quedaba con ese scroll.
    // Poner esto sólo en la página nueva no bastó.
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    try { window.scrollTo(0, 0); } catch (e) {}

    localStorage.setItem('barstock.activeLocationName', name);
    if (window.BARSTOCK_CONFIG) {
      window.BARSTOCK_CONFIG.LOCATION_NAME = name;
    }
    // Recargar fondo de la locacion seleccionada
    if (window.BarStockBackground?.loadSavedBackground) {
      window.BarStockBackground.loadSavedBackground();
    }
  }



  const initialLocation = getActiveLocationName();

  if (window.BARSTOCK_CONFIG && initialLocation) {
    window.BARSTOCK_CONFIG.LOCATION_NAME = initialLocation;
  }


  async function renderActiveLocationControls(){
    const badge = document.getElementById('locationBadge');
    const select = document.getElementById('headerLocationSelect');
    const locName = document.getElementById('bsLocName');
    const locChip = document.getElementById('bsLocChip');

    const activeName = getActiveLocationName();

    if (badge) badge.textContent = '';
    if (locName) locName.textContent = activeName || 'Sin locación';

    if (!select) return;

    try {
      const locations = await getAllowedLocations();

      if (!locations || locations.length <= 1) {
        if (locChip) locChip.style.cursor = 'default';
        return;
      }

      select.innerHTML = locations.map(location => (
        `<option value="${location.name}">${location.name}</option>`
      )).join('');
      select.value = activeName;

      // Fix double-click issue — trigger mousedown on select when chip is clicked
      if (locChip) {
        locChip.onclick = function(e) {
          e.stopPropagation();
          var evt = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
          select.dispatchEvent(evt);
          select.focus();
          select.click();
        };
      }

      select.onchange = () => {
        setActiveLocationName(select.value);
        window.location.reload();
      };

      if (locChip) {
        locChip.style.cursor = 'pointer';
        locChip.onclick = (e) => {
          e.stopPropagation();
          const isOpen = select.style.pointerEvents === 'auto';
          if (isOpen) {
            select.style.opacity = '0';
            select.style.pointerEvents = 'none';
          } else {
            select.style.opacity = '1';
            select.style.pointerEvents = 'auto';
            select.focus();
          }
        };
        document.addEventListener('click', (e) => {
          if (!locChip.contains(e.target) && !select.contains(e.target)) {
            select.style.opacity = '0';
            select.style.pointerEvents = 'none';
          }
        });
      }
    } catch (error) {
      console.warn('Could not load header location selector', error);
    }
  }

  document.addEventListener('DOMContentLoaded', renderActiveLocationControls);

  window.BarStockLocationAccess = {
    getAllowedLocations,
    getActiveLocationName,
    setActiveLocationName
  };
})();
