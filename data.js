// Pénsum: Ingeniería en Ciencias de la Computación (Virtual), código 904, plan 2024.
// Universidad Don Bosco. Tomado del portal EstudiantesPlus (ESTPensum).
// req: códigos de prerrequisito (hay que aprobarlos todos).
// uvReq: unidades valorativas aprobadas que pide la materia (seminarios: 130 UV).
// group: grupo electivo. Se cursa UNA materia de TEC01 y UNA de TEC02.

export const PENSUM = {
  carrera: "Ingeniería en Ciencias de la Computación",
  modalidad: "Virtual",
  codigo: "904",
  plan: "2024",
  maxUV: 32,
};

export const COURSES = [
  // Ciclo I
  { id: "CAD941", name: "Cálculo Diferencial", level: 1, req: [] },
  { id: "EOE901", name: "Expresión Oral y Escrita", level: 1, req: [] },
  { id: "PRE941", name: "Programación Estructurada", level: 1, req: [] },
  { id: "QUG941", name: "Química General", level: 1, req: [] },
  // Ciclo II
  { id: "AVM941", name: "Álgebra Vectorial y Matrices", level: 2, req: [] },
  { id: "CAI941", name: "Cálculo Integral", level: 2, req: ["CAD941"] },
  { id: "CDP941", name: "Cinemática y Dinámica de Partículas", level: 2, req: ["CAD941"] },
  { id: "MDB941", name: "Modelamiento y Diseño de Base de Datos", level: 2, req: ["PRE941"] },
  { id: "POO941", name: "Programación Orientada a Objetos", level: 2, req: ["PRE941"] },
  // Ciclo III
  { id: "ADS941", name: "Análisis y Diseño de Sistemas Informáticos", level: 3, req: ["MDB941", "POO941"] },
  { id: "CVV941", name: "Cálculo de Varias Variables", level: 3, req: ["AVM941", "CAI941"] },
  { id: "ESA941", name: "Estadística Aplicada", level: 3, req: ["CAI941"] },
  { id: "EYM941", name: "Electricidad y Magnetismo", level: 3, req: ["CAI941", "CDP941", "QUG941"] },
  { id: "PED941", name: "Programación con Estructuras de Datos", level: 3, req: ["POO941"] },
  // Ciclo IV
  { id: "CAA941", name: "Cálculo Avanzado", level: 4, req: ["CVV941"] },
  { id: "DMD941", name: "Datawarehouse y Minería de Datos", level: 4, req: ["MDB941"] },
  { id: "EDI941", name: "Ecuaciones Diferenciales", level: 4, req: ["CVV941"] },
  { id: "LIC941", name: "Lenguajes Interpretados en el Cliente", level: 4, req: ["MDB941", "POO941"] },
  { id: "OFC941", name: "Oscilaciones, Fluidos y Calor", level: 4, req: ["CAI941", "CDP941"] },
  // Ciclo V
  { id: "ACE941", name: "Análisis de Circuitos Eléctricos", level: 5, req: ["EYM941"] },
  { id: "ACO941", name: "Arquitectura de Computadoras", level: 5, req: ["EYM941", "PRE941"] },
  { id: "AEE941", name: "Análisis y Evaluación Económica", level: 5, req: ["ESA941"] },
  { id: "ANF901", name: "Antropología Filosófica", level: 5, req: [] },
  { id: "GEA941", name: "Gestión Ambiental", level: 5, req: ["QUG941"] },
  // Ciclo VI
  { id: "DDP941", name: "Dirección de Proyectos", level: 6, req: ["AEE941", "GEA941"] },
  { id: "DRD941", name: "Diseño de Redes de Datos", level: 6, req: [] },
  { id: "PSC901", name: "Pensamiento Social Cristiano", level: 6, req: [] },
  { id: "SIO941", name: "Sistemas Operativos", level: 6, req: ["ACO941"] },
  // Ciclo VII
  { id: "AMN941", name: "Aplicación de Métodos Numéricos", level: 7, req: ["ACE941", "EDI941", "PRE941"] },
  { id: "IRD941", name: "Interconexión de Redes de Datos", level: 7, req: ["DRD941"] },
  { id: "ISO941", name: "Ingeniería de Software", level: 7, req: ["ADS941", "DDP941"] },
  { id: "LIS941", name: "Lenguajes Interpretados en el Servidor", level: 7, req: ["LIC941"] },
  // Ciclo VIII
  { id: "AYC941", name: "Autómatas y Compiladores", level: 8, req: ["AMN941", "PED941"] },
  { id: "DPS941", name: "Diseño y Programación de Software Multiplataforma", level: 8, req: ["DMD941", "PED941"] },
  { id: "DSS941", name: "Diseño de Sistemas de Seguridad / Redes de Datos", level: 8, req: ["DRD941", "IRD941"] },
  { id: "GCS941", name: "Gestión de la Calidad del Software", level: 8, req: ["ISO941"] },
  // Ciclo IX
  { id: "ASR941", name: "Admón. e Implem. de Servicios de Red / SO Propietarios", level: 9, req: ["DRD941", "IRD941"] },
  { id: "DSM941", name: "Desarrollo de Software para Móviles", level: 9, req: ["DPS941"] },
  { id: "NTI941", name: "Normalización de Tecnologías de la Información", level: 9, req: ["ISO941"] },
  { id: "SGC941", name: "Seminario de Gestión del Conocimiento", level: 9, req: [], uvReq: 130, group: "TEC01" },
  { id: "SSI941", name: "Seminario de Seguridad Informática", level: 9, req: [], uvReq: 130, group: "TEC01" },
  { id: "STI941", name: "Seminario de Gobierno de TI", level: 9, req: [], uvReq: 130, group: "TEC01" },
  // Ciclo X
  { id: "ASI941", name: "Admin. e Implem. de Servicios de Red / SO Libres", level: 10, req: ["DRD941", "IRD941"] },
  { id: "AUS941", name: "Auditoría de Sistemas", level: 10, req: ["ISO941"] },
  { id: "DSE941", name: "Desarrollo de Software Empresarial", level: 10, req: ["DMD941", "LIS941"] },
  { id: "SCN941", name: "Seminario de Gestión de la Continuidad del Negocio", level: 10, req: ["STI941"], group: "TEC02" },
  { id: "SGA941", name: "Seminario de Aplicación del Conocimiento", level: 10, req: ["SGC941"], group: "TEC02" },
  { id: "SIN941", name: "Seminario de Inteligencia de Negocios", level: 10, req: ["SSI941"], group: "TEC02" },
].map((c) => ({ uv: 4, ...c }));

// Rutas de seminarios: eliges una (TEC01 en ciclo IX y su continuación TEC02 en ciclo X).
export const TRACKS = [
  { id: "SGC", label: "Gestión del Conocimiento", pair: ["SGC941", "SGA941"] },
  { id: "SSI", label: "Seguridad Informática", pair: ["SSI941", "SIN941"] },
  { id: "STI", label: "Gobierno de TI", pair: ["STI941", "SCN941"] },
];

export const TOTAL_COURSES = 44; // 42 obligatorias + 2 seminarios
export const TOTAL_UV = 176;
