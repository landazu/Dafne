# Esquema de la historia clínica EJE (generado desde la app — no editar a mano)

Cada línea: `clave` — etiqueta — tipo. Usa SOLO estas claves y, en las de opciones, EXACTAMENTE una de las listadas.

## 1 · Datos generales del proceso
- `fechaApertura` — Fecha de apertura — fecha yyyy-mm-dd
- `expediente` — N.º de historia clínica / expediente — texto
- `terapeutaResp` — Terapeuta responsable — texto
- `modalidadInterv` — Modalidad de intervención — una de: PBT | ACT | CFT | DBT | BA | EFT | Combinada
- `formatoSesion` — Formato de sesión — una de: Presencial | Virtual | Híbrida
- `tipoAtencion` — Tipo de atención — una de: Individual | Pareja | Familiar | Infantil-adolescente | Grupal | Otro
- `derivadoPor` — Derivado por — una de: Ninguno | Familiar | Médico | Psiquiatra | Psicólogo | Institución educativa | Empresa | Abogado | Otro
- `motivoDerivacion` — Motivo de derivación (si aplica) — texto
- `quienSolicita` — Quién solicita la atención — una de: Paciente | Madre-padre | Representante legal | Pareja | Institución | Otro

## 4 · Consentimiento y confidencialidad
- `consentFirmado` — Consentimiento informado firmado — una de: Sí | No | Pendiente
- `encuadreExplicado` — Se explicó el encuadre del servicio — una de: Sí | No
- `limitesExplicados` — Se explicaron los límites de confidencialidad — una de: Sí | No
- `autorizaCoordinacion` — Autoriza contacto para coordinación clínica — una de: Sí | No | Solo con autorización previa
- `autorizaInterconsulta` — Autoriza interconsulta con otros profesionales — una de: Sí | No | Según el caso
- `obsEticas` — Observaciones éticas relevantes — texto

## 5 · Motivo de consulta
- `motivoPaciente` — ¿Qué te trae a consulta? (en palabras del paciente) — texto
- `problemaTerapeuta` — Problema principal identificado por el terapeuta — texto
- `desdeCuando` — Desde cuándo ocurre — texto
- `evolucionProblema` — Cómo ha evolucionado — una de: Mejoró | Empeoró | Se mantiene | Fluctúa
- `detonantes` — Qué lo intensifica o detona (antecedentes funcionales) — texto
- `aliviadores` — Qué lo alivia o mantiene alejado (consecuencias que refuerzan evitación o alivio) — texto
- `intentosSolucion` — ¿Qué ha intentado hacer para solucionarlo? (incluye si la solución intentada es parte del problema) — texto
- `expectativasProceso` — ¿Qué espera conseguir con el proceso terapéutico? — texto

## 6 · Situación actual e impacto
- `areasAfectadas` — Áreas afectadas — varias de: Emocional | Familiar | Pareja | Social | Laboral | Académica | Sueño | Alimentación | Salud física | Sexualidad | Economía | Legal | Otro (array JSON)
- `interferencia` — Nivel de interferencia actual — una de: Leve | Moderado | Alto | Severo
- `manifestaciones` — Manifestaciones actuales referidas — varias de: Ansiedad | Tristeza | Irritabilidad | Llanto frecuente | Culpa | Miedo | Ataques de pánico | Pensamientos repetitivos | Dificultad para dormir | Cambios en apetito | Cansancio | Desmotivación | Dificultad de concentración | Conflictos interpersonales | Duelo | Estrés laboral | Problemas de pareja | Conductas impulsivas | Otro (array JSON)
- `malestarDesc` — Descripción breve del malestar actual — texto
- `funcionamiento` — Funcionamiento actual — una de: Conservado | Parcialmente afectado | Muy afectado

## 7 · Antecedentes relevantes
- `terapiaPrevia` — ¿Ha recibido terapia antes? — una de: Sí | No
- `terapiaPreviaDetalle` — Cuándo y por qué motivo — texto
- `atencionActual` — ¿Recibe atención psicológica/psiquiátrica actual? — una de: Sí | No
- `atencionActualDetalle` — Profesional o institución (si aplica) — texto
- `hospitalizaciones` — Hospitalizaciones previas por salud mental — una de: Sí | No
- `intentosPreviosTx` — Intentos previos de solución o tratamientos anteriores — texto
- `enfermedades` — Enfermedades médicas relevantes — texto
- `medicacion` — Medicación actual — texto
- `alergias` — Alergias o condiciones importantes — texto
- `sueno` — Sueño — una de: Adecuado | Alterado | Insomnio | Hipersomnia | Pesadillas
- `alimentacion` — Alimentación — una de: Adecuada | Disminuida | Aumentada | Alterada
- `actividadFisica` — Actividad física — una de: Sí | No | Ocasional
- `alcohol` — Alcohol — una de: No | Ocasional | Frecuente | Problemático
- `tabaco` — Tabaco o vape — una de: No | Ocasional | Frecuente
- `otrasSustancias` — Otras sustancias — una de: Sí | No
- `sustanciasDetalle` — Detalle de consumo (si aplica) — texto
- `famSaludMental` — Antecedentes familiares de salud mental — una de: Sí | No | No sabe
- `famDetalle` — Detalle familiar — texto
- `famEventos` — Antecedentes familiares de suicidio, violencia, consumo problemático u otros — texto

## 8 · Contexto familiar, social y vital
- `redApoyo` — Red de apoyo principal — varias de: Familia | Pareja | Amigos | Comunidad | Institución | Ninguna | Otra (array JSON)
- `personasSignificativas` — Personas significativas actualmente — texto
- `relacionFamiliar` — Relación familiar actual — una de: Funcional | Con conflictos | Distante | Violenta | Ambivalente | Otro
- `situacionLaboral` — Situación laboral o académica actual — texto
- `eventosVitales` — Eventos vitales relevantes recientes — varias de: Separación | Duelo | Enfermedad | Cambio laboral | Migración | Conflicto familiar | Conflicto legal | Violencia | Crisis económica | Maternidad-paternidad | Otro (array JSON)
- `aspectosCulturales` — Aspectos culturales, espirituales o religiosos relevantes — texto
- `procesoJudicial` — Proceso judicial, laboral, educativo o institucional relacionado — texto

## 9 · Evaluación breve de riesgo
- `ideacion` — Ideación suicida actual — una de: No | Sí | No explorado
- `autolesiones` — Autolesiones actuales o recientes — una de: No | Sí | No explorado
- `intentosSuicidas` — Intentos suicidas previos — una de: No | Sí
- `danoOtros` — Ideas de daño hacia otras personas — una de: No | Sí | No explorado
- `violencia` — Violencia actual o riesgo de violencia — una de: No | Sí | Sospecha
- `violenciaIntrafam` — Violencia intrafamiliar, abuso o vulnerabilidad — una de: No | Sí | Sospecha
- `consumoRiesgo` — Consumo problemático con riesgo asociado — una de: Sí | No
- `redDisponible` — Red de apoyo disponible — una de: Sí | Parcial | No
- `factoresProtectores` — Factores protectores identificados — texto
- `riesgoNivel` — Nivel de riesgo clínico actual — una de: Bajo | Moderado | Alto | Emergente
- `accionesTomadas` — Acciones tomadas — varias de: No requiere acción inmediata | Psicoeducación | Plan de seguridad | Contacto de emergencia | Derivación a psiquiatría | Derivación médica | Derivación a emergencia | Activación de ruta de protección | Otro (array JSON)
- `obsRiesgo` — Observaciones de riesgo — texto

## 10 · Observación clínica inicial / examen mental breve
- `apariencia` — Apariencia y autocuidado — una de: Adecuado | Descuidado | Llamativo | No valorable
- `actitud` — Actitud durante la sesión — una de: Colaboradora | Reservada | Ansiosa | Defensiva | Hostil | Desorganizada | Otra
- `orientacion` — Orientación — una de: Conservada | Alterada | No valorable
- `atencionConc` — Atención y concentración — una de: Conservada | Disminuida | Fluctuante
- `lenguaje` — Lenguaje — una de: Claro | Escaso | Acelerado | Lento | Incoherente | Otro
- `cursoPensamiento` — Curso del pensamiento — una de: Coherente | Rumiativo | Bloqueado | Desorganizado | Acelerado | Otro
- `contenidoPensamiento` — Contenido del pensamiento relevante — varias de: Preocupaciones | Culpa | Ideas de minusvalía | Ideas obsesivas | Ideas persecutorias | Ideas suicidas | Otro (array JSON)
- `animoReferido` — Estado de ánimo referido — texto
- `afectoObservado` — Afecto observado — una de: Congruente | Ansioso | Triste | Irritable | Lábil | Restringido | Incongruente
- `juicio` — Juicio y conciencia de problema — una de: Conservados | Parciales | Limitados
- `conductaSesion` — Conducta durante la sesión — texto
- `obsClinicaInicial` — Observación clínica breve del terapeuta — texto

## 11 · Formulación clínica inicial — matriz EEMM
- `hipotesisFuncional` — Hipótesis funcional inicial (qué función cumple el patrón, qué lo mantiene, en qué contextos se activa) — texto
- `recursosFlexibilidad` — Contexto de cambio y recursos de flexibilidad ya identificados — texto
- `dxSistema` — Diagnóstico (opcional, solo para fines administrativos) — una de: No establecido en primera sesión | CIE | DSM
- `dxCodigo` — Código y descripción (si aplica) — texto
- `eemm_<dim>_estado` — una de: Adaptativo | Mixto | Desadaptativo — y `eemm_<dim>_nota` — texto — para cada dim: afecto, cognicion, atencion, self, motivacion, conducta, biofisio, sociocultural

## 12 · Procesos objetivo de cambio
- `procesoObj1` — Proceso objetivo 1 (dimensión EEMM) — texto
- `procesoObj2` — Proceso objetivo 2 (dimensión EEMM) — texto
- `procesoObj3` — Proceso objetivo 3 (dimensión EEMM) — texto
- `procesoPriorizado` — Proceso priorizado para iniciar — texto
- `motivacionNivel` — Nivel de motivación para el proceso — una de: Bajo | Medio | Alto
- `expectativasPaciente` — Expectativas del paciente — una de: Realistas | Parcialmente realistas | Requieren ajuste | No valorado

## 13 · Plan inicial de intervención
- `modalidadSugerida` — Modalidad sugerida — una de: Individual | Pareja | Familiar | Grupal | Interconsulta | Derivación
- `frecuencia` — Frecuencia sugerida — una de: Semanal | Quincenal | Según evolución | Otra
- `lineaInicial` — Línea inicial de trabajo — varias de: Evaluación funcional | Psicoeducación | Regulación emocional | Defusión cognitiva | Activación conductual | Habilidades DBT | Trabajo compasivo (CFT) | Duelo | Habilidades parentales | Pareja | Trauma | Autoestima | Estrés laboral | Otro (array JSON)
- `instrumentos` — Instrumentos sugeridos (batería MAPA) — varias de: WHO-5 | MPFI-24 | CFQ | VQ | RUMBO (PBAT) | Otro (array JSON)
- `derivaciones` — Derivaciones o interconsultas sugeridas — varias de: No aplica | Psiquiatría | Medicina | Neurología | Trabajo social | Nutrición | Abogado | Institución educativa | Otro (array JSON)
- `acuerdos` — Acuerdos o tareas para la próxima sesión — texto
- `proximaFecha` — Fecha próxima sesión — fecha yyyy-mm-dd

## 14 · Cierre del registro inicial
- `cierreTerapeuta` — Nombre del terapeuta — texto
- `cierreFecha` — Fecha de registro — fecha yyyy-mm-dd
- `duracionSesion` — Duración de la sesión — texto
- `firma` — Firma digital / registro profesional — texto

(99 campos + 16 claves EEMM)
