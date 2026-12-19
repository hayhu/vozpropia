# REVIEW — VozPropia promo (104 s, 1920×1080, 30 fps)

## Decisiones creativas
- Storyline A «Una voz, todos los idiomas» (ver STORYLINES.md). No construidas: B «La prueba a ciegas», C «Un día sin nube».
- Toda la narración es la propia VozPropia: voz de narrador diseñada con OmniVoice (instruct «male, middle-aged, low pitch»,
  semilla 1234), clonada como perfil «Narrador VozPropia» con registro de consentimiento, 21 frases verificadas con Whisper.
- Pantallas 100 % reales (capturas de la app en marcha a 3840×2160), sin maquetas.
- El espectro de barras es el espectro real de la narración (40 bandas, 30 fps, assets/spectrum.js).
- Apartado SIN GPU con datos medidos en este PC (work/bench/*.json):
  GPU GTX 1060: 4,58 s de audio en 5,99 s (2.ª y 3.ª ejecución; la 1.ª, con carga, 13,9 s).
  Solo CPU (OMNIVOICE_DEVICE=cpu, i5-8400): 4,6 s de audio en 47,9 / 53,5 / 46,6 s → media 49,3 s.
  El audio que suena en «Escucha» (assets/voice/cpu_proof.wav) se generó en ese modo CPU.

## Medido vs. solo mirado
- `check`: sin errores ni avisos tras las correcciones. Fotogramas revisados en 2 hojas de contacto + reencuadres.
- El sonido se ha medido (niveles, ducking calculado de los tramos de voz), no escuchado.
- No comprobado: legibilidad a 360 px de ancho (el texto mínimo es 34 px a 1080p).

## Plano más débil
- Paso 4 (selector de idiomas): el recorte deja la columna izquierda de la app cortada. Con más tiempo, recapturar con el
  combobox centrado o hacer un barrido lateral.
- El cierre «Cómo se hizo» es estático 13 s a propósito (data-hold): es para leer.

## Avisos mantenidos
- `data-hold` en el cierre: lectura deliberada.
- La pantalla de Sistema en modo CPU muestra el nombre de la GPU física del equipo en «Hardware en vivo»; ese panel se
  evita en encuadre. (Es un detalle de la app a pulir: en modo CPU no debería destacar la GPU.)
