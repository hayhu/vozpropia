/**
 * Phonetically rich Spanish text (ñ, ll, rr, j, z, qu, g…), 33 words: about
 * 11–14 s read at a calm pace, inside the engine's 20 s transcript limit.
 */
export const READING_SCRIPT =
  'El viejo reloj de la plaza marcaba las doce cuando Julia cruzó la calle con su pequeño perro. ' +
  '«¿Quieres un café?», preguntó Ramón desde la puerta del bar, mientras caía una lluvia suave.'

export interface TextTemplate {
  id: string
  label: string
  text: string
}

const ES: TextTemplate[] = [
  {
    id: 'saludo',
    label: 'Saludo',
    text: 'Hola, soy yo. Esta es una prueba de mi voz clonada con VozPropia, generada por completo en mi propio equipo.',
  },
  {
    id: 'formacion',
    label: 'Formación',
    text: 'Bienvenidos al módulo tres. En esta lección aprenderemos, paso a paso, a configurar el entorno de trabajo y a resolver los errores más habituales.',
  },
  {
    id: 'contestador',
    label: 'Contestador',
    text: 'Gracias por llamar. En este momento no puedo atenderte; deja tu mensaje después de la señal y te devolveré la llamada lo antes posible.',
  },
  {
    id: 'narracion',
    label: 'Narración',
    text: 'Aquella mañana el pueblo despertó envuelto en niebla. Nadie imaginaba que, antes del anochecer, todo habría cambiado para siempre.',
  },
  {
    id: 'expresivo',
    label: 'Expresivo',
    text: '¿De verdad? ¡No me lo puedo creer! Es la mejor noticia que me han dado en todo el año. Gracias, de corazón.',
  },
]

/** Sample texts per output language (ISO 639-1 base code). */
export const TEMPLATES_BY_LANGUAGE: Record<string, TextTemplate[]> = {
  es: ES,
  en: [
    { id: 'en-hello', label: 'Saludo', text: "Hi, it's me. This is a test of my cloned voice speaking English, generated entirely on my own computer." },
    { id: 'en-training', label: 'Formación', text: "Welcome to module three. In this lesson we'll set up the workspace step by step and fix the most common errors." },
    { id: 'en-voicemail', label: 'Contestador', text: "Thanks for calling. I can't take your call right now; please leave a message after the tone and I'll get back to you soon." },
  ],
  fr: [
    { id: 'fr-hello', label: 'Saludo', text: "Bonjour, c'est moi. Voici un essai de ma voix clonée qui parle français, générée entièrement sur mon ordinateur." },
    { id: 'fr-training', label: 'Formación', text: 'Bienvenue dans le module trois. Dans cette leçon, nous allons configurer pas à pas notre environnement de travail.' },
  ],
  de: [
    { id: 'de-hello', label: 'Saludo', text: 'Hallo, ich bin es. Das ist ein Test meiner geklonten Stimme auf Deutsch, vollständig auf meinem eigenen Computer erzeugt.' },
    { id: 'de-training', label: 'Formación', text: 'Willkommen zu Modul drei. In dieser Lektion richten wir Schritt für Schritt unsere Arbeitsumgebung ein.' },
  ],
  it: [
    { id: 'it-hello', label: 'Saludo', text: 'Ciao, sono io. Questa è una prova della mia voce clonata che parla italiano, generata interamente sul mio computer.' },
    { id: 'it-training', label: 'Formación', text: 'Benvenuti al modulo tre. In questa lezione configureremo passo dopo passo il nostro ambiente di lavoro.' },
  ],
  pt: [
    { id: 'pt-hello', label: 'Saludo', text: 'Olá, sou eu. Este é um teste da minha voz clonada falando português, gerada inteiramente no meu próprio computador.' },
    { id: 'pt-training', label: 'Formación', text: 'Bem-vindos ao módulo três. Nesta lição vamos configurar, passo a passo, o nosso ambiente de trabalho.' },
  ],
  ca: [
    { id: 'ca-hello', label: 'Saludo', text: "Hola, sóc jo. Aquesta és una prova de la meva veu clonada parlant en català, generada al meu propi ordinador." },
  ],
  gl: [
    { id: 'gl-hello', label: 'Saludo', text: 'Ola, son eu. Esta é unha proba da miña voz clonada falando en galego, xerada no meu propio ordenador.' },
  ],
  eu: [
    { id: 'eu-hello', label: 'Saludo', text: 'Kaixo, ni naiz. Hau euskaraz hitz egiten duen nire ahots klonatuaren proba bat da, nire ordenagailuan sortua.' },
  ],
  ja: [
    { id: 'ja-hello', label: 'Saludo', text: 'こんにちは、私です。これは日本語を話す私のクローン音声のテストで、すべて自分のパソコンで生成しました。' },
    { id: 'ja-training', label: 'Formación', text: '第三章へようこそ。このレッスンでは、作業環境を一歩ずつ設定していきます。' },
  ],
  zh: [
    { id: 'zh-hello', label: 'Saludo', text: '你好，是我。这是我的克隆声音说中文的测试，完全在我自己的电脑上生成。' },
    { id: 'zh-training', label: 'Formación', text: '欢迎来到第三单元。在这节课中，我们将一步一步地配置工作环境。' },
  ],
  ar: [
    { id: 'ar-hello', label: 'Saludo', text: 'مرحبًا، هذا أنا. هذا اختبار لصوتي المستنسخ وهو يتحدث العربية، وقد تم إنشاؤه بالكامل على حاسوبي.' },
  ],
  ko: [
    { id: 'ko-hello', label: 'Saludo', text: '안녕하세요, 저예요. 이것은 한국어로 말하는 제 복제 음성 테스트이며, 전부 제 컴퓨터에서 만들었습니다.' },
  ],
  ru: [
    { id: 'ru-hello', label: 'Saludo', text: 'Привет, это я. Это проверка моего клонированного голоса на русском языке, созданного полностью на моём компьютере.' },
  ],
  nl: [
    { id: 'nl-hello', label: 'Saludo', text: 'Hallo, ik ben het. Dit is een test van mijn gekloonde stem in het Nederlands, volledig op mijn eigen computer gemaakt.' },
  ],
}

/** Kept for callers that only want the Spanish set. */
export const TEXT_TEMPLATES = ES

export function templatesFor(code: string): TextTemplate[] {
  return TEMPLATES_BY_LANGUAGE[code] ?? []
}

export const ALL_TEMPLATE_TEXTS = new Set(Object.values(TEMPLATES_BY_LANGUAGE).flatMap((list) => list.map((t) => t.text)))
