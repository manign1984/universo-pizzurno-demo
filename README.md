# Universo Pizzurno · demostración pública

Prototipo 0.2.5 de una cronología espacial interactiva centrada en Pablo Antonio Pizzurno. Todos los registros de ejemplo (entidades, fechas, vínculos y evidencia simulada) son **ficticios** y no constituyen hallazgos históricos.

## Exploración del lienzo

- Arrastrá el lienzo en ambos ejes; la coordenada horizontal representa el tiempo.
- Usá la rueda, el pellizco táctil, los botones de zoom o el deslizador para acercarte y alejarte.
- El zoom semántico revela tres niveles: décadas agrupadas, vínculos y fechas, y fichas individuales con una breve descripción. Los grupos muestran un registro representativo (el primero por fecha, salvo que se marque expresamente un hito). Las cantidades agrupadas y la selección provisional no miden relevancia histórica.
- Seleccioná un grupo para enfocar sus registros o una ficha individual para abrir el detalle.
- La única escala de tiempo está en el borde inferior y comparte las coordenadas del lienzo: al acercar, sus marcas pasan de décadas a años y meses; el zoom horizontal alcanza 2400 % y el vertical se limita al 900 %. Si un acercamiento deja fuera de vista vertical todas las fichas de ese tramo, se acerca automáticamente a la más próxima sin modificar el intervalo temporal. Las subdivisiones no agregan precisión a fechas que solo consignan un año. Las marcas de color muestran las fechas de inicio o, cuando faltan, de fin de los registros visibles. Arrastrá la escala para desplazarte o usá la rueda para hacer zoom sobre el punto señalado. Las flechas del teclado también funcionan sobre el lienzo; +, - y 0 controlan el zoom.
- La vista de tabla anterior y los registros sin fecha siguen disponibles.
- El lienzo utiliza el espacio disponible de la ventana; la cabecera compacta conserva solo la identificación y el aviso de demostración. Los controles específicos de cada vista aparecen cuando corresponde. El modo expandido permite utilizar una superficie mayor.

La versión de investigación y sus fuentes permanecen separadas y privadas. No se han copiado registros de la investigación ni enlaces a sus planillas.

## Archivos

Abrí `index.html` en un navegador o visitá el sitio de GitHub Pages. No requiere dependencias. Los archivos son `index.html`, `styles.css`, `app.js` (filtros, tabla y fichas), `canvas.js` (cámara y lienzo bidimensional) y `data.js` (datos sintéticos).
