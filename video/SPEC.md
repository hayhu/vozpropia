# SPEC — VozPropia promo

GOAL:    el espectador entiende en 100 s que puede clonar su voz en español, hacerla hablar en otros idiomas,
         en su propio ordenador, incluso sin tarjeta gráfica.
OUTPUT:  HyperFrames 1920×1080, 30 fps.
TIME:    104 s × 30 = 3120 frames. Música 122 BPM → 14,75 frames por beat.
LOOK:    suelo carbón #121214 (el de la app) SOLO cuando lo llena la UI real o tipografía gigante;
         inundaciones de color ámbar #F2994A con tinta #1D1208 en los golpes (saludos alternos, revelación, SIN GPU, claim).
         Tinta clara #ECEBE8; verde #5CC395 = correcto; rojo #F07272 = tachado. Un acento por plano.
         Display: Archivo Black, 200–320 px, tracking −2 %. Japonés: Noto Sans JP 900. Texto: Inter 700/400, ≥ 34 px.
         Medio: capturas reales de la app (3840×2160) con cámara (punch-in 1,6–2,4×) y espectro REAL de la voz
         (40 bandas, calculado del audio) como barras redondeadas.
OBJECTS: la app real (pantallas capturadas), el espectro de la voz, el logo de 4 barras de la app, una tarjeta gráfica
         dibujada (PCB verde oscuro, ventilador, conector dorado) tachada.
MOTION:  llegada expo.out 0,3–0,5 s; salida power3.in 0,18–0,25 s; cámara power2.inOut 0,6–0,9 s;
         whip horizontal con blur 20 px; palabras 0,067 s de separación; motion blur de render activado.
SHOTS:   ver STORYLINES.md A; cada escena = un archivo en compositions/.
BANNED:  vacío oscuro con elementos flotando pequeños; glow/partículas; degradados morados; tres tarjetas en fila;
         logo anclado en esquina; todo apareciendo con fade+slide; título sobre captura oscurecida; texto moviéndose mientras se lee.
QA:      2 s (saludo legible), 15 s (tachados), 19 s (logo), 36 s (calidad), 46 s (subtítulo inglés),
         58 s (SIN GPU), 67 s (carrera de barras), 73 s (audio CPU), 82 s (claim), 95 s (cómo se hizo).
