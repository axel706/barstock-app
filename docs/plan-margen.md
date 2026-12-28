# El margen que aprende (opción 2, 28 de diciembre de 2026)

Axel: "Siento que las sugerencias están muy infladas… debemos tener un plan
y sistema correcto". El análisis entero está en su documento "BarStock: que
la orden sugiera lo justo". Aquí, lo que quedó en el código y cómo se
decide.

## Los pasos

1. **La reserva de más suma lo que faltó, no lo que se compró**
   (`src/ritmo.js`, `colchonExtra`). Se ve desde ya: baja la sugerencia.
2. **Cada orden guarda lo que se sugirió** (`src/sugerido-guardado.js`,
   tabla `order_suggestions`, migración 067). La corre Axel.
3. **El margen que aprende corre escondido al lado** (`src/margen.js`). No
   sale en pantalla ni cambia una cantidad.
4. **Después de 4 lunes con conteo se decide.** Lo enciende Axel.

## Cómo se decide

`BarStockMargen.decidir`, con las órdenes ya juzgadas de una locación:

- Hacen falta **4 lunes** con su conteo cerrado. Un lunes sin conteo (o con
  una resta que no cuadra) no cuenta: se espera al siguiente.
- Gana el margen nuevo sólo si se quedó corto **las mismas veces o menos** y
  además pidió **menos botellas** que la sugerencia de la pantalla.
- Si pide más botellas pero falta menos veces, la regla dice que no. Se le
  enseñan los dos números a Axel y decide él.
- Nada se enciende solo.

Cada producto queda, al cerrar el conteo, con las dos formas:

- **corto**: con lo que se usó de verdad, no llegaba a la siguiente entrega.
- **de más**: se pidió y sobró para otra vuelta entera.
- **justo**: lo demás.

Para mirarlo sin la app (sólo lectura):

```sql
select l.name, o.week_start, o.vendor, o.result->>'estado' as estado,
       o.result->'hoy' as hoy, o.result->'nueva' as nueva
  from order_suggestions o join locations l on l.id = o.location_id
 order by 1, 2, 3;
```

En la consola del navegador: `await BarStockSugeridoGuardado.resumen()`.

## Lo que salió al probarlo con Crown

Del 28 de septiembre al 27 de diciembre, 160 productos, en simulación
(botellas de media en la estantería / veces corto):

| | con Toast | sólo conteos |
|---|---|---|
| Como estaba | 507 / 67 | 513 / 65 |
| Con el paso 1 | 474 / 72 | 480 / 75 |
| Con el margen que aprende | 447 / 67 | 470 / 65 |

Con las 7 órdenes de verdad del 2 de noviembre al 14 de diciembre, desde la
estantería de cada lunes: 1,523 botellas y 43 faltas, contra 1,536 y 52 de
la pantalla con el paso 1.

**El tope y el margen de 1.3 se eligieron con estos mismos datos**, así que
no prueban nada solos: para eso son los 4 lunes.

El primer margen que se probó (1.1, sin tope) se quedaba en 475 / 61: contra
la sugerencia ya arreglada no bajaba botellas. La causa era una sola semana,
los 151 Nino Prosecco del 3 de agosto, que le ponía 33 botellas de margen
durante trece semanas. Con cada semana contada como mucho por 3 veces lo
típico, eso desaparece.

## Lo que no se reabre

- El par no depende de lo que haya en la estantería (Axel, 26 de diciembre).
- Sin cuentas de fiestas en los pares (#111, quitado en #113).
- Corregir enero con el año pasado: sólo hay un año, y no ganaba nada claro.
