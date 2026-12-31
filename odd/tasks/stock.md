# Stock de materias primas y productos

Rama `feat/stock`, en el worktree `charoli-gestion-worktrees/stock`. Entrega: un commit por tarea. Tests: `npm test` y pgTAP (`supabase/tests/stock_test.sql`).

## Specs

- **S1** Hay stock de materias primas, de productos terminados y de subgrupos. "Los subgrupos tienen stock propio: armar el producto descuenta subgrupos ya hechos".
- **S2** Las materias primas se descuentan "Al producir": "stock de materias primas y productos, con registro de producción". Producir baja los componentes directos de la receta (materias primas con sus dos mermas, subgrupos con la merma de uso) y suma el producto.
- **S3** El consumo queda congelado en la producción: cambiar la receta después no altera el pasado. Antes de registrar se pueden corregir las cantidades reales.
- **S4** Los movimientos se calculan en una vista a partir de los documentos: remito de compra recibido (+), factura de compra confirmada sin remito (+), producción, remito de venta emitido (−), factura de venta autorizada sin remito (−) y ajustes. Anular o editar un documento corrige el stock solo.
- **S5** Hay una fecha de inicio: los documentos anteriores no cuentan. Se arranca con un conteo inicial.
- **S6** El stock negativo se avisa, no se bloquea.
- **S7** Las notas de crédito no mueven stock. Una devolución física se carga como ajuste.
- **S8** Una factura sin remito se puede marcar como "la mercadería entra (o sale) por remito" para no contarla dos veces. La marca se puede poner y sacar después de confirmada.
- **S9** Pantallas: saldos con alerta de mínimo, detalle de movimientos por artículo, producciones y ajustes.

## Decisiones técnicas

- Las materias primas se llevan en su unidad de uso, la de las recetas; la pantalla muestra el equivalente en unidad de compra. Los productos, en su unidad.
- La conversión de una compra se congela al recibir o confirmar (`stock_entrada_compra`): corregir un factor después no cambia lo ya ingresado.
- La presentación de venta (`factor_venta`) se copia al ítem al guardarlo (`factor_stock`), igual que la unidad.
- Producciones y ajustes no se editan ni se borran: se anulan con motivo.
- La fecha de inicio no cambia mientras haya ajustes o producciones vigentes.

## Fuera de alcance

Depósitos múltiples, lotes, reservas de pedidos, valorización del stock y órdenes de producción planificadas.

## Tasks

- [x] T1 Base: esquema, vistas, RLS y pgTAP (S1 a S8), inline. Commit 6fdf9f6.
- [x] T2 Saldos, movimientos, ajustes, conteo y mínimos (S1, S5, S6, S9), inline. Commit 1ef646a.
- [x] T3 Producción (S2, S3, S6, S9), inline. Commit eeb5a53.
- [x] T4 Marca en las facturas (S8), menú y README, inline. Commit e562e6b.

## Log

- L1 (2026-12-31), pedido original: "Vamos a trabajar en el modulo de stock que esta sin armar."
- L2 (2026-12-31): "Al producir. Diseño stock de materias primas y productos, con registro de producción".
- L3 (2026-12-31): "Sí, se guardan. Los subgrupos tienen stock propio: armar el producto descuenta subgrupos ya hechos".
- L4 (2026-12-31), evidencia: pgTAP de stock 67/67 y el resto de la suite SQL sin fallas, en una copia de la base local. Pantallas probadas en el navegador contra esa copia: inicio, conteo en unidad de compra, ajuste, mínimo, producción con consumo corregido y su anulación, y la marca en facturas de compra y de venta. Las migraciones no se aplicaron ni a la base local compartida ni a la remota.
- L5 (2026-12-31), verificación independiente: S1 a S8 correctas en la base y sin regresiones en compras, ventas ni la API. Corregido en 9490513: "0.125" se leía como 125 (ahora es decimal, y "1.500" se rechaza por ambiguo), las listas de más de 1000 filas se cortaban y los ajustes anulados no se veían.
