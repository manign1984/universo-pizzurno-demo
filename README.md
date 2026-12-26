# Universo Pizzurno · demostración pública

Prototipo 0.4.1 de una cronología espacial interactiva centrada en Pablo Antonio Pizzurno. Todos los registros de ejemplo (entidades, fechas, vínculos y evidencia simulada) son **ficticios** y no constituyen hallazgos históricos.

## Exploración del lienzo

- Arrastrá el lienzo en ambos ejes; la coordenada horizontal representa el tiempo.
- Usá la rueda, el pellizco táctil, los botones de zoom o el deslizador para acercarte y alejarte.
- El zoom semántico revela tres niveles: décadas agrupadas, vínculos y fechas, y fichas individuales con una breve descripción. Los grupos muestran un registro representativo (el primero por fecha, salvo que se marque expresamente un hito). Las cantidades agrupadas y la selección provisional no miden relevancia histórica.
- Seleccioná un grupo para enfocar sus registros o una ficha individual para abrir el detalle. Escribí en el buscador para filtrar sin cambiar la posición de la cámara; presioná Enter para enfocar los resultados. Elegí un período para navegar hacia él.
- Los desplazamientos intencionales cercanos son breves; los lejanos pueden mostrar un panorama intermedio, desplazarse a escala amplia y acercarse al destino. No hay rotaciones. Un recorrido dura como máximo 1050 ms. Durante un recorrido largo entre períodos se muestra temporalmente el contexto (con los filtros de tipo/búsqueda vigentes); se recupera el período elegido al llegar o detener el recorrido.
- La rueda, el pellizco, las flechas, el arrastre, un clic sobre el lienzo o la tecla Escape interrumpen el movimiento en curso. Seleccionar otra vista o cambiar de tamaño también detiene la animación. Si el sistema indica movimiento reducido, el enfoque cambia directamente al destino. El indicador existente muestra el destino/fase, y la regla de tiempo acompaña a la cámara.
- La única escala de fechas está en el borde inferior y comparte las coordenadas del lienzo: al acercar, sus marcas pasan de décadas a años y meses. La cámara aplica un factor de zoom único del 100 % al 2400 % a ambos ejes normalizados. La rueda conserva el punto del mundo bajo el cursor; el pellizco conserva el punto debajo del centro del gesto, salvo en los límites del mundo. No hay recentrado automático durante la navegación manual. Las subdivisiones no agregan precisión a fechas que solo consignan un año. Las marcas de color muestran las fechas de inicio o, cuando faltan, de fin de los registros visibles. Arrastrá la escala para desplazarte o usá la rueda para hacer zoom sobre el punto señalado. Las flechas del teclado también funcionan sobre el lienzo; +, - y 0 controlan el zoom.
- Un único lienzo blanco reúne personas e instituciones en ambos lados del eje biográfico. El selector Malla permite activar una cuadrícula de referencia (apagada por defecto), elegir la separación temporal y vertical y el grosor de cada línea; cuando las líneas se comprimen demasiado, se dibuja un múltiplo de la separación para evitar saturar la pantalla. Las preferencias duran durante la sesión.
- La escala inferior tiene fondo transparente y texto negro. El eje horizontal de Pizzurno utiliza los años cumplidos en cada aniversario del nacimiento (11 de julio de 1865) hasta el fallecimiento (20 de marzo de 1940, a los 74 años). Fuente biográfica pública: [Biblioteca Nacional de Maestros](https://bnm.educacion.gob.ar/homenaje-a-pablo-pizzurno/). No prolonga edades fuera de su vida. El eje vive en el mismo mundo que las fichas; Centrar eje devuelve únicamente la cámara vertical al centro, sin cambiar fecha ni acercamiento.
- La distancia vertical al eje **no** mide todavía la intensidad del vínculo. Las posiciones son de presentación; no se ha asignado ninguna fuerza de relación.
- La vista de tabla anterior y los registros sin fecha siguen disponibles.
- El lienzo utiliza el espacio disponible de la ventana; la cabecera compacta conserva solo la identificación y el aviso de demostración. Los controles específicos de cada vista aparecen cuando corresponde. El modo expandido permite utilizar una superficie mayor.

La versión de investigación y sus fuentes permanecen separadas y privadas. No se han copiado registros de la investigación ni enlaces a sus planillas.

## Arquitectura espacial 0.3–0.4.1

- `world.js` construye la escena canónica una vez con todos los registros fechados. El eje X representa la fecha proyectada por la fuente y el eje Y representa únicamente una ubicación de presentación, no un vínculo ni una jerarquía. Los filtros seleccionan miembros sin recalcular sus posiciones.
- `scene-layout.js` contiene un registro de filas por ID para los datos de demostración. En 0.4.1 se migraron las posiciones verticales una sola vez para eliminar las bandas por tipo; luego, al añadir registros, se reservan los lugares anteriores y el mundo puede ampliarse simétricamente alrededor del eje biográfico. Para conservar nuevas asignaciones entre publicaciones, guardar el resultado de `TimelineWorld.snapshot()` en el registro de posiciones. Si se corrige una fecha, el eje X debe reflejar la corrección.
- Las agrupaciones de décadas y subperíodos también tienen sus propias coordenadas fijas. El acercamiento semántico cambia de representación, no mueve las ubicaciones de los registros individuales. Las tarjetas conservan un tamaño legible; si se superponen, se muestra el marcador interactivo en su posición real y se puede hacer más zoom o seleccionarlo.
- `camera.js` es el motor matemático, independiente del DOM, con proyección/inversión, límites, zoom anclado y desplazamiento. `canvas.js` controla los gestos y proyecta la escena en HTML; el redibujado ocurre bajo demanda. El método puro `planRoute()` utiliza una trayectoria directa o de tres fases según la distancia normalizada a la ventana, con duración acotada, interpolación suave y cancelación. Es una implementación propia, no una reproducción exacta del algoritmo de vuelo de Prezi. La optimización para escenas masivas se reserva para versiones posteriores.
- Pruebas reproducibles sin dependencias: `node test-camera.js`, `node test-motion.js` y `node test-biography.js`.

## Archivos

Abrí `index.html` en un navegador o visitá el sitio de GitHub Pages. No requiere dependencias. Los módulos de escena y cámara, los controles y el renderizador, los estilos y los datos sintéticos son archivos independientes. No se requiere servidor de aplicación.
