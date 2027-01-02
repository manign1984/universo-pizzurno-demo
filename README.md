# Universo Pizzurno · versión pública de desarrollo

Prototipo 0.5.59 de una cronología espacial interactiva centrada en Pablo Antonio Pizzurno. Se han retirado todos los registros de ejemplo: el lienzo parte vacío, salvo por el eje biográfico basado en las fechas públicas de nacimiento y fallecimiento. Solo se incorporarán registros documentados cuya publicación se autorice.

## Edición local
La herramienta activa se identifica con el relleno de color de la barra superior, que también contiene los controles de zoom. El borde inferior queda reservado para la escala temporal. Los extremos del eje biográfico se identifican únicamente por las edades 0 y 74.
Abrí **Editar** desde la cronología, o `editor.html`. La aplicación inicia un borrador local vacío. Podés guardar fichas de personas, instituciones y acontecimientos, crear fuentes con sus referencias y documentos, y editar los vínculos existentes. Se puede empezar por la fuente y reutilizarla después. Una ficha por revisar puede estar incompleta. El guardado de una ficha marcada como documentada pide una referencia, una fuente, un enlace o un adjunto. Esta comprobación no evalúa su validez histórica.

- Guardá cada formulario con el botón correspondiente. El borrador se almacena en IndexedDB en el perfil actual del navegador. La aplicación guarda hasta 30 cambios previos. Moverse a un cambio anterior y editar desde allí reemplaza los pasos posteriores. Evitá editar el mismo borrador en varias pestañas.
- La herramienta de edición es de acceso público. El borrador queda en el navegador. Al conectar GitHub, la sincronización utiliza el repositorio privado. El almacenamiento no tiene autenticación ni cifrado propio y queda accesible en el mismo perfil y origen web. Para material reservado usá un perfil de confianza. No dependas de una sesión de incógnito ni del almacenamiento del navegador como copia permanente.
- **Descargar copia** crea un JSON que contiene el estado actual, notas y adjuntos originales. El historial no se incluye. Guardalo en una ubicación privada. **Abrir copia** permite recuperarlo en otro navegador con confirmación previa. El límite práctico depende de la memoria y la cuota disponibles. La publicación de registros sigue siendo un proceso separado.
- Podés usar un año, un año y mes o una fecha completa. Las fichas sin fecha o fuera de 1865–1942 permanecen en la biblioteca. El desplazamiento de una ficha en el lienzo solo afecta la altura. El inicio fija su posición horizontal y una barra indica el intervalo. Los vínculos conectan los objetos ubicados y pueden usar el eje de Pizzurno como extremo. Una línea a ese eje sin fecha propia toma la posición horizontal del otro objeto solo para dibujarse.
- El botón Texto o un doble clic en el fondo abren una caja de texto editable inmediatamente en el lienzo. La barra contextual permite aplicar tipografía del sistema, tamaño, color, negrita, cursiva, subrayado, tachado, mayúsculas, resaltado, alineación, espaciado y opacidad a toda la caja. Los tiradores permiten mover y redimensionar durante la edición. Al terminar con Listo, Ctrl+Enter, Escape o al seleccionar otro elemento, se guarda una sola operación en el historial. Propiedades abre el inspector completo para capas, bloqueos, escala, enlaces y notas. Conserva los saltos de línea y se ajusta al ancho del bloque; la altura se amplía automáticamente para mostrar todo el contenido. El control de alto establece un mínimo. Podés mover y redimensionar objetos, bloquearlos, duplicarlos, cambiar su orden, ajustar colores, agregar notas y hacer marcos que acompañen objetos libres. Los marcos se mueven desde el título. En el editor, todos los elementos cambian sus dimensiones junto con el zoom; los nuevos se crean con un tamaño cómodo para el acercamiento actual. Los anteriores conservan sus dimensiones originales en la vista general. La escala individual, disponible en Aspecto y capas, permite variar la importancia visual sin cambiar las fechas. La biblioteca permite ubicar detalles pequeños; para recorrer el lienzo incluso sobre una imagen que cubre toda la pantalla, mantené Espacio y arrastrá. Seleccioná un objeto del lienzo y presioná Supr para eliminarlo con confirmación (no mientras se escribe); los bloqueos, referencias y el historial se respetan. No se incluyen recorridos de presentación.
- En **Fuente** y las fichas existentes de **Medios** podés adjuntar JPG, PNG, WebP y PDF. También podés arrastrar un archivo al lienzo o pegar una imagen. El visor de PDF depende del navegador. Las imágenes adjuntas a Medios o Fuente se muestran completas, sin contornos, fondos ni recortes; mantienen las proporciones originales al redimensionar o acercar. El ancho y la escala controlan el tamaño y la altura es automática. Se ignoran los parámetros antiguos de recorte sin modificar los archivos ni romper las copias previas. Los PDF se identifican sin recuadro en el lienzo y se abren íntegros desde Ver original. Los enlaces externos se abren al pulsarlos.

### Escala de trabajo y detalles históricos
- En el editor, el acercamiento llega al 409600 % (4096×), con entrada directa del porcentaje en la barra superior. La escala del 100 % es ahora una referencia de trabajo fija: cada año mide 297 mm virtuales (1122,52 px a 96 px/pulgada) y la banda vertical original mide 210 mm virtuales (793,70 px). **Vista general** calcula el acercamiento necesario para encuadrar todo el intervalo según la ventana, sin alterar coordenadas. **100 % A4** vuelve a la escala de trabajo sobre el punto actual. Al insertar desde un panorama inferior al 50 %, el editor se acerca automáticamente a la escala A4 para que el elemento sea visible.
- La escala inferior llega a subdivisiones diarias cuando su separación en pantalla lo permite. Se respetan los días reales de cada mes, incluidos los años bisiestos, usando la misma proyección de fechas que las fichas.
- El tamaño tipográfico de Texto admite de 1 a 160, en pasos de 0,5 unidades. La escala del objeto, distinta del zoom, admite de 0,01 a 200 %. El botón **Ajustar al zoom** de la barra de texto cambia las dimensiones de la caja completa (sin mover sus coordenadas); en el inspector de otros objetos, aplicá el ajuste con **Guardar cambios**. Crear después de acercarte produce elementos de un tamaño cómodo para esa vista. Los objetos existentes conservan sus valores, fechas y coordenadas; su proporción respecto de un año cambia deliberadamente. El ancho de las cajas admite hasta 2400 unidades y el alto hasta 1800, por lo que cabe una A4 apaisada completa.
- El espacio vertical disponible es diez veces el de la vista general original. Se puede recorrer arrastrando hacia arriba o abajo, sin cambiar las posiciones o tamaños de objetos guardados. Vista general vuelve al panorama biográfico original; para ubicar objetos muy alejados o diminutos, usá la biblioteca. La coordenada vertical sigue sin representar una medida histórica.
- Las copias anteriores conservan su compatibilidad y dimensiones: no se modifican los elementos almacenados automáticamente. Las copias nuevas que utilicen escalas o coordenadas fuera de los límites anteriores necesitan esta versión o una posterior.

- La versión 0.5.7 dibuja el texto con una tipografía de referencia y una transformación geométrica independiente, tanto durante la edición como después de guardar. Esto evita que un mínimo tipográfico del navegador (por ejemplo, 12 px) impida usar tamaños menores. El tamaño, la escala del objeto, el zoom, el espaciado y los datos guardados siguen siendo independientes.

## Exploración del lienzo

- Arrastrá el lienzo en ambos ejes; la coordenada horizontal representa el tiempo.
- Usá la rueda, el pellizco táctil, los botones de zoom o el deslizador para acercarte y alejarte.
- El zoom semántico revela tres niveles: décadas agrupadas, vínculos y fechas, y fichas individuales con una breve descripción. Los grupos muestran un registro representativo (el primero por fecha, salvo que se marque expresamente un hito). Las cantidades agrupadas y la selección provisional no miden relevancia histórica.
- Seleccioná un grupo para enfocar sus registros o una ficha individual para abrir el detalle. Escribí en el buscador para filtrar sin cambiar la posición de la cámara; presioná Enter para enfocar los resultados. Elegí un período para navegar hacia él.
- Los desplazamientos intencionales cercanos son breves; los lejanos pueden mostrar un panorama intermedio, desplazarse a escala amplia y acercarse al destino. No hay rotaciones. Un recorrido dura como máximo 1050 ms. Durante un recorrido largo entre períodos se muestra temporalmente el contexto (con los filtros de tipo/búsqueda vigentes); se recupera el período elegido al llegar o detener el recorrido.
- La rueda, el pellizco, las flechas, el arrastre, un clic sobre el lienzo o la tecla Escape interrumpen el movimiento en curso. Seleccionar otra vista o cambiar de tamaño también detiene la animación. Si el sistema indica movimiento reducido, el enfoque cambia directamente al destino. El indicador existente muestra el destino/fase, y la regla de tiempo acompaña a la cámara.
- La única escala de fechas está en el borde inferior y comparte las coordenadas del lienzo: al acercar, sus marcas pasan de décadas a años y meses. La vista pública conserva su escala anterior; el editor utiliza la nueva referencia A4 fija en ambos ejes. La rueda conserva el punto del mundo bajo el cursor; el pellizco conserva el punto debajo del centro del gesto, salvo en los límites del mundo. No hay recentrado automático durante la navegación manual. Las subdivisiones no agregan precisión a fechas que solo consignan un año. Las marcas de color muestran las fechas de inicio o, cuando faltan, de fin de los registros visibles. Arrastrá la escala para desplazarte o usá la rueda para hacer zoom sobre el punto señalado. Las flechas del teclado también funcionan sobre el lienzo; +, - y 0 controlan el zoom.
- Un único lienzo blanco reúne personas e instituciones en ambos lados del eje biográfico. El selector Malla permite activar una cuadrícula de referencia (apagada por defecto), elegir la separación temporal y vertical y el grosor de cada línea; cuando las líneas se comprimen demasiado, se dibuja un múltiplo de la separación para evitar saturar la pantalla. Las preferencias duran durante la sesión.
- La escala inferior tiene fondo transparente y texto negro. El eje horizontal de Pizzurno utiliza los años cumplidos en cada aniversario del nacimiento (11 de julio de 1865) hasta el fallecimiento (20 de marzo de 1940, a los 74 años). Fuente biográfica pública: [Biblioteca Nacional de Maestros](https://bnm.educacion.gob.ar/homenaje-a-pablo-pizzurno/). No prolonga edades fuera de su vida. El eje vive en el mismo mundo que las fichas; la tecla E, con el lienzo o la escala enfocados, devuelve únicamente la cámara vertical al centro, sin cambiar fecha ni acercamiento. La regla inferior conserva su interacción y su período visible accesible sin una fila de controles adicional.
- La distancia vertical al eje **no** mide todavía la intensidad del vínculo. Las posiciones son de presentación; no se ha asignado ninguna fuerza de relación.
- La vista de tabla anterior y los registros sin fecha siguen disponibles.
- El lienzo utiliza el espacio disponible de la ventana; el título del proyecto ocupa un bloque compacto al comienzo de la barra de herramientas, sin una cabecera separada. Los controles se distribuyen en una fila cuando el ancho lo permite y se ajustan a pantallas pequeñas. Los controles específicos de cada vista aparecen cuando corresponde. El modo expandido permite utilizar una superficie mayor.

La versión de investigación y sus fuentes permanecen separadas y privadas. No se han copiado registros de la investigación ni enlaces a sus planillas.

## Arquitectura espacial 0.3–0.4.4

- `world.js` construye la escena canónica una vez con todos los registros fechados. El eje X representa la fecha proyectada por la fuente y el eje Y representa únicamente una ubicación de presentación, no un vínculo ni una jerarquía. Los filtros seleccionan miembros sin recalcular sus posiciones.
- `scene-layout.js` contiene un registro de filas por ID para los registros publicados. En 0.4.1 se migraron las posiciones verticales una sola vez para eliminar las bandas por tipo; luego, al añadir registros, se reservan los lugares anteriores y el mundo puede ampliarse simétricamente alrededor del eje biográfico. Para conservar nuevas asignaciones entre publicaciones, guardar el resultado de `TimelineWorld.snapshot()` en el registro de posiciones. Si se corrige una fecha, el eje X debe reflejar la corrección.
- Las agrupaciones de décadas y subperíodos también tienen sus propias coordenadas fijas. El acercamiento semántico cambia de representación, no mueve las ubicaciones de los registros individuales. Las tarjetas conservan un tamaño legible; si se superponen, se muestra el marcador interactivo en su posición real y se puede hacer más zoom o seleccionarlo.
- `camera.js` es el motor matemático, independiente del DOM, con proyección/inversión, límites, zoom anclado y desplazamiento. `canvas.js` controla los gestos y proyecta la escena en HTML; el redibujado ocurre bajo demanda. El método puro `planRoute()` utiliza una trayectoria directa o de tres fases según la distancia normalizada a la ventana, con duración acotada, interpolación suave y cancelación. Es una implementación propia, no una reproducción exacta del algoritmo de vuelo de Prezi. La optimización para escenas masivas se reserva para versiones posteriores.
- Las pruebas técnicas generan coordenadas abstractas exclusivamente dentro de los scripts de prueba (no se cargan en el sitio). Pruebas reproducibles sin dependencias: `node test-camera.js`, `node test-motion.js`, `node test-biography.js`, `node test-draft.js` y `node test-detail.js`.

## Archivos

Abrí `index.html` en un navegador o visitá el sitio de GitHub Pages. No requiere dependencias. Los módulos de escena y cámara, los controles y el renderizador, los estilos y el archivo de registros son componentes independientes. No se requiere servidor de aplicación.


## 0.5.49 · Sincronización de ChatGPT Sites (31/12/2026)

- GitHub Pages conserva la cronología como inicio y el editor en `editor.html`.
- Botonera: Persona, Institución y Acontecimiento individuales; se retiraron únicamente los accesos de creación Vínculo, Marco y Medios, el atajo 100 % A4 y el rótulo Editor local. Los tipos de registro existentes, sus editores y sus datos permanecen compatibles. No se retiraron las operaciones de zoom, fuentes, formas, texto, guías o correspondencia.
- Correspondencia: lector desplazable, redimensionable por bordes y esquinas y maximizable; transcripción y documento en paralelo; controles de páginas, archivos adjuntos y PDF de Drive con los permisos originales. Se conserva la incorporación aditiva de fondos sin duplicar IDs y el historial local.
- Privacidad: no se incluye el catálogo reservado del CDH ni sus facsímiles, ni el JSON personal, ni la base histórica privada. La edición pública no incorpora el fondo automáticamente. Una copia propia puede abrirse desde **Editar → Abrir copia**; revisá el número de elementos y descargá primero una copia del borrador actual. Las copias completas sustituyen el borrador (con opción de deshacer), mientras que un fondo válido se agrega. El origen de GitHub Pages tiene su propio IndexedDB, independiente de ChatGPT Sites. Para configurar la sincronización privada consultá la sección 0.5.58.
- Respaldo anterior de software: rama `respaldo-pre-sites-2026-12-31`, commit `36c4bcd69131545eb8df3514108fa99e070cca94`. Repositorio privado de investigación independiente, sin alteraciones.
- Pruebas: `node test-reader-window.js` y las cinco suites previas; validación offline de una copia privada de 270 elementos (sin incorporarla al repositorio). La comprobación visual en navegador queda separada de estas pruebas. 

**Verificación posterior a la publicación:** GitHub Pages sirvió `editor.js?v=0.5.49`. Se comprobó visualmente la botonera, el eje cronológico, una ficha existente de correspondencia y el lector con facsímil (PDF con acceso autorizado) y transcripción. Se probó arrastrar, redimensionar, maximizar, restaurar y cerrar el lector; sin errores de consola observados ni alteración del recuento de registros locales. Las siete suites, incluida `test-correspondencia.js`, pasan. La copia completa no se reimportó en el navegador real para evitar reemplazar el borrador más reciente.

## 0.5.50 (publicada; activación personal pendiente) · Guardado privado y versionado

La rama de datos `datos-editor` del repositorio **privado** `manign1984/universo-pizzurno` contiene el estado del editor en `editor/estado.json`. No modificar la rama main histórica. La versión pública no contiene datos privados ni credenciales.

- Conectar mediante un token personal de acceso detallado (fine-grained), con expiración y acceso exclusivamente a este repositorio, permiso Contents lectura/escritura. Desde 0.5.51 se puede recordar la clave por navegador. No pegar credenciales en el chat ni en commits.
- Guardado manual y automático tras 30 segundos de inactividad (si no hay una edición de texto pendiente). Cada cambio confirmado genera un commit con control de concurrencia y lectura posterior de verificación. Si cambia la rama o falla la red, se detiene la sincronización y se conserva la copia local.
- El historial remoto muestra hasta 50 cambios recientes. Restaurar una versión crea un nuevo commit; no reescribe el pasado. Las versiones más antiguas siguen accesibles desde GitHub.
- La importación aditiva acepta copias del editor, conserva IDs, fuentes y adjuntos, agrega solo registros nuevos y rechaza todo el lote si hay IDs con contenido distinto. El guardado local y su historial anterior permanecen disponibles.
- No hay servicio externo, OAuth ni token permanente. La conexión debe autorizarse nuevamente al recargar. Archivos JSON de hasta 40 MB; para mayores tamaños se necesita una arquitectura con almacenamiento documental separado. Las imágenes de previsualización descargables no forman parte de la copia JSON; los adjuntos originales incluidos sí.
- Prueba remota real pendiente de autorización del usuario. `node test-github-sync.js` verifica API simulada y conflictos; las siete suites anteriores continúan funcionando.

Respaldo inicial comprobado en la rama privada `datos-editor` antes de activar la interfaz. La vista aislada de prueba mostró el editor, la botonera nueva y el modal de conexión, sin errores de consola. Las pruebas no usan credenciales reales. La activación requiere que su propietario cree y use un token limitado al repositorio privado.

## 0.5.51 · Recordar conexión en esta computadora (31/12/2026)

Por solicitud del propietario, el editor ofrece recordar la autorización en el perfil local del navegador y reconectarse automáticamente al iniciar. Una única entrada de la clave existente es necesaria tras actualizar desde 0.5.50. El token se almacena en IndexedDB cifrado con AES-GCM y una clave local no exportable de Web Crypto. No se envía al repositorio público ni se incluye en los respaldos. La protección no equivale a una bóveda: otros scripts del mismo origen web o personas con acceso al perfil local podrían utilizar la autorización. Usar solo en un perfil propio de confianza. **Cerrar sesión en este equipo** elimina la autorización recordada; si vence o se revoca, será necesario introducir una nueva. Los datos privados y el historial de GitHub siguen separados del código público. Las discrepancias entre borradores conservan la confirmación de reconciliación existente. Pruebas: `node test-credential-store.js` y las ocho suites anteriores.

## 0.5.52 · Ejes por fuente documental

Las fichas de acontecimiento con `sourceLane` se presentan en un renglón identificado por la fuente asociada. Los marcadores cercanos se agrupan visualmente y permiten abrir cada ficha individual; sin fecha o fuera del eje, las fichas siguen disponibles en la biblioteca. No se publican registros privados en el repositorio de la interfaz.

La lectura sincronizada solicita metadatos en formato object de GitHub y recupera el blob cuando el archivo supera 1 MB, sin modificar las credenciales.

## 0.5.53 · Identidad visual de los ejes documentales

Cada eje obtiene un acento estable propio de su fuente, una banda de papel con doble regla, una cabecera editorial y marcadores con silueta de libro. Las fichas individuales mantienen sus controles originales y heredan el color de la fuente salvo modificación individual. El color se puede ajustar desde la ficha de la fuente. No se alteran los datos, posiciones, fechas ni las fuentes sin eje.

## 0.5.54 · Lectura de acontecimientos sobre el eje

Una línea fina une los marcadores de cada fuente. Los círculos con número indican cuántas fichas contiene cada grupo. Debajo aparece el año, el intervalo de años o la fecha según el espacio disponible.

Al pulsar un grupo, la cámara encuadra el período y abre la primera ficha en orden cronológico. Las flechas recorren las fichas, incluso si varias comparten una fecha. En pantallas amplias también hay una lista lateral. Un clic en un marcador individual o en una ficha fechada de la biblioteca muestra su detalle, la fuente y la página disponible. **Editar ficha** abre el formulario habitual. La cruz de la tarjeta o **Esc** recuperan el encuadre de partida.

La presentación se calcula en pantalla. Las fechas, las coordenadas guardadas, las referencias y el formato del archivo se conservan. Las fichas sin fecha o fuera de escala siguen disponibles en la biblioteca.

Para probar la distribución, las fechas coincidentes y el encuadre con registros de ejemplo, ejecutar `node test-source-lane.js`.

## 0.5.55 · Acontecimientos en una misma fecha

Al acercar el eje, una ramificación une las fichas al punto temporal que comparten. Cada tarjeta tiene su título y su fecha, y se puede seleccionar directamente. El detalle conserva su cita y el acceso a **Editar ficha**. Al abrir un registro desde la biblioteca se selecciona ese mismo acontecimiento entre sus vecinos de la misma fuente y el mismo renglón.

En la vista general se mantienen los grupos. Cuando las tarjetas no caben juntas en el detalle, se pueden recorrer horizontalmente con los controles laterales. La separación se calcula únicamente en pantalla y conserva la precisión de cada fecha, incluso cuando la fuente solo indica un año de finalización.

## 0.5.56 · Respuesta de los acontecimientos al pasar el mouse

Los marcadores y las fichas del lienzo muestran el cursor de mano y se amplían suavemente al pasar el mouse. Vuelven a su tamaño al retirar el puntero. El efecto cubre también las fichas nuevas de tipo acontecimiento, con fuente asociada o sin ella. El punto común permite enfocar las fichas que comparten fecha.

La ampliación es visual. El nivel de zoom de la cámara, los datos y las medidas guardadas permanecen iguales. La preferencia de reducir movimiento del sistema desactiva la transición.

## 0.5.57 · Navegación entre tarjetas

Las filas extensas conservan la posición elegida mientras se redibuja el lienzo. Se pueden recorrer por grupos con las flechas o de a una con la rueda. El intervalo de una tarjeta con dos fechas del mismo año muestra el año una sola vez. La ficha completa conserva la referencia original.

## 0.5.58 · Sesión por equipo y sincronización entre navegadores

En **GitHub**, ingresá una clave de acceso detallado limitada al repositorio privado de datos. Podés elegir una diferente por computadora. **Recordar la conexión en este navegador** conserva la autorización en el perfil personal. El acceso se reanuda al abrir el editor, incluso tras reiniciar la computadora. Si vence o se revoca la autorización, ingresá otra clave. La navegación privada, el borrado de datos y el cambio de perfil pueden requerir una nueva conexión.

Al iniciar, se compara el borrador con la última copia verificada. El editor abre la versión vigente de GitHub cuando el borrador local sigue intacto. También revisa la rama al volver a una pestaña inactiva si pasó un minuto desde la consulta y no hay ediciones o lecturas en curso. **Sincronizar** permite consultar en cualquier momento. Abrir el editor no publica cambios locales.

Si hay dos copias distintas sin una base común verificada, el editor resguarda la local en IndexedDB antes de ofrecer **Abrir versión de GitHub**. **Incorporar sin reemplazar** agrega a la copia remota únicamente elementos locales nuevos y requiere confirmar el guardado posterior. Los identificadores incompatibles bloquean esa combinación. Los respaldos del equipo se descargan desde **GitHub → Respaldos en este navegador**. Permanecen separados del historial de deshacer, pero dependen del almacenamiento del navegador. Para una copia externa, descargá el archivo y mantenelo en un lugar privado.

Antes de cambiar de equipo comprobá que aparezca **Respaldado en GitHub**. **Cerrar sesión en este equipo** olvida la autorización de ese perfil y mantiene el borrador local. Para revocar el acceso de una clave utilizá la configuración personal de GitHub.

Pruebas con datos ficticios en Node: `node test-session-sync.js`, `node test-sync-remember-ui.js`, `node test-credential-store.js` y `node test-github-sync.js`.

## 0.5.59 · Herramientas del archivo

Los diez botones del editor combinan el nombre de la herramienta con una ilustración de época. El retrato es ilustrativo. Las imágenes se distribuyen juntas en `herramientas.webp` y los nombres y accesos de teclado se mantienen en el HTML. Al pasar el puntero se amplía solo la ilustración, salvo si el sistema pide reducir el movimiento. El borde verde identifica las herramientas activas.

Al abrir un panel, la barra se adapta al ancho disponible. En pantallas angostas se puede desplazar la fila de herramientas horizontalmente. El zoom queda accesible fuera de esa fila. Esta versión conserva el formato de los datos y la conexión con el repositorio privado.
