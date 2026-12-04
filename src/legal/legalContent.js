/*
 * Documentos legales de Aventra (Términos, Privacidad, Uso aceptable,
 * Reembolsos y SLA). Los datos de la empresa y los compromisos de servicio
 * están en LEGAL_INFO para cambiarlos en un solo lugar.
 */

export const LEGAL_INFO = {
  // Titular del servicio (la empresa dueña de Aventra)
  // Aventra es la marca; EPICA SRL es la empresa titular y la parte del contrato
  companyName: "EPICA SRL",
  email: "soporte@aventrard.com",
  website: "app.aventrard.com",
  lastUpdated: "4 de diciembre de 2026",

  // Compromisos de servicio
  uptime: "99.5 %",
  backupFrequency: "una vez al día",
  backupRetention: "7 días",
  recoveryPointHours: 24,
  recoveryTimeHours: 8,
  supportHours: "lunes a viernes de 8:00 a. m. a 6:00 p. m. y sábados de 8:00 a. m. a 12:00 p. m. (hora de República Dominicana)",
  dataRetentionDays: 90,
};

const I = LEGAL_INFO;

export const LEGAL_DOCUMENTS = [
  {
    slug: "terminos",
    title: "Términos y condiciones",
    short: "Términos",
    intro: `Estos términos regulan el uso de Aventra, el sistema de facturación electrónica, punto de venta, inventario y contabilidad ofrecido en ${I.website}. Aventra es una marca registrada de ${I.companyName}, empresa titular del servicio; en estos documentos, "Aventra" se refiere a ${I.companyName}. Al crear una cuenta o usar el servicio, aceptas estos términos en nombre propio y de la empresa que registras.`,
    sections: [
      {
        title: "1. El servicio",
        paragraphs: [
          "Aventra es un software como servicio (SaaS) que permite emitir facturas y comprobantes fiscales electrónicos (e-CF), registrar ventas en caja, controlar inventario, gestionar clientes, cobros, gastos y reportes.",
          "La emisión de e-CF se realiza a través de un proveedor de servicios de facturación electrónica autorizado, que transmite los comprobantes a la Dirección General de Impuestos Internos (DGII). Aventra no es la DGII ni actúa en su nombre.",
        ],
      },
      {
        title: "2. Cuenta y usuarios",
        list: [
          "Debes ser mayor de edad y tener autoridad para obligar a la empresa que registras.",
          "La información que registres (razón social, RNC, datos fiscales) debe ser verdadera y estar actualizada.",
          "El usuario principal (Master) es responsable de los usuarios que crea, de los permisos que les da y de lo que hacen dentro de la cuenta.",
          "Eres responsable de mantener tus contraseñas en secreto. Avísanos de inmediato si sospechas un acceso no autorizado.",
        ],
      },
      {
        title: "3. Responsabilidad fiscal",
        paragraphs: [
          "Tú eres el contribuyente. Eres el único responsable del contenido de tus facturas y comprobantes: montos, impuestos, tipo de comprobante, datos del cliente y su envío a tiempo, así como de cumplir con la Ley 32-23 de Facturación Electrónica, el Código Tributario (Ley 11-92) y las normas de la DGII.",
          "Aventra calcula impuestos y arma los comprobantes según la configuración que tú defines. Revisa tus comprobantes antes de emitirlos. Aventra no presta asesoría fiscal ni contable; consulta a tu contador.",
          "Un e-CF se considera válido cuando la DGII lo acepta. Las intermitencias o caídas de la DGII o del proveedor de facturación electrónica pueden retrasar la aceptación; Aventra reintenta los envíos de forma automática, pero no controla esos sistemas.",
        ],
      },
      {
        title: "4. Activar o desactivar la facturación electrónica",
        paragraphs: [
          "La facturación electrónica (e-CF) se activa y desactiva con un interruptor en la configuración de tu empresa. Ese interruptor lo controla tu empresa, no Aventra.",
        ],
        list: [
          "Te recomendamos mantenerlo activado en todo momento.",
          "Mientras esté desactivado, las facturas que emitas no se envían a la DGII como comprobantes fiscales electrónicos.",
          "Para desactivarlo, el usuario debe aceptar un aviso de responsabilidad. Queda constancia de quién lo desactivó, la fecha, la hora y la dirección IP.",
          "Cada vez que se desactiva, Aventra envía un correo de aviso al usuario que lo hizo, a los usuarios Master y al correo de la empresa.",
          `Desactivarlo es decisión y responsabilidad exclusiva de tu empresa. ${I.companyName} no es responsable por las facturas emitidas sin e-CF ni por sanciones, multas, recargos o reclamos de la DGII o de terceros que se deriven de ello.`,
          "Usar el sistema para emitir ventas sin el comprobante que exige la ley puede llevar a la suspensión de la cuenta, según la Política de uso aceptable.",
        ],
      },
      {
        title: "5. Planes, prueba gratis y pagos",
        list: [
          "Los planes (Emprendedor, Pyme y Empresarial) se pagan por adelantado de forma mensual o anual, según el plan elegido.",
          "La prueba gratis dura 15 días. Si no cancelas antes de que termine, se cobra el plan elegido de forma automática.",
          "Los pagos con tarjeta se procesan mediante Stripe. Aventra no guarda los números de tus tarjetas.",
          "La suscripción se renueva automáticamente al final de cada período hasta que la canceles.",
          "Si un pago falla, el acceso a los módulos se bloquea hasta que se actualice el pago. Tus datos se conservan.",
          "Podemos actualizar los precios en cualquier momento. Los nuevos precios aplican de inmediato a las nuevas contrataciones. Si ya tienes una suscripción, te avisaremos por correo al menos 15 días antes de tu siguiente renovación, que es cuando se aplicará el nuevo precio.",
          "Los pagos no son reembolsables. Consulta la Política de reembolsos y cancelaciones.",
        ],
      },
      {
        title: "6. Tus datos",
        paragraphs: [
          "Los datos que registras en Aventra (clientes, productos, facturas y demás) son tuyos. Nos das permiso para guardarlos y procesarlos solo para prestarte el servicio, como se explica en la Política de privacidad.",
          `Puedes exportar tus reportes en cualquier momento. Si cancelas, tus datos se conservan durante ${I.dataRetentionDays} días después de terminar la suscripción para que puedas reactivarla o pedirnos una copia; después pueden eliminarse. Conservar tus comprobantes durante el plazo que exige la ley es tu responsabilidad.`,
        ],
      },
      {
        title: "7. Uso aceptable y suspensión",
        paragraphs: [
          "Debes usar Aventra según la Política de uso aceptable. Podemos suspender o cancelar cuentas que la incumplan, que pongan en riesgo la seguridad o estabilidad del servicio o que usen el sistema para actividades ilegales.",
        ],
      },
      {
        title: "8. Disponibilidad y soporte",
        paragraphs: [
          "Los compromisos de disponibilidad, mantenimiento, soporte y compensación están en el Acuerdo de Nivel de Servicio (SLA).",
        ],
      },
      {
        title: "9. Propiedad intelectual",
        paragraphs: [
          "El software, el diseño, la marca Aventra y su código son propiedad de su titular. Te damos una licencia de uso limitada, no exclusiva e intransferible mientras tu suscripción esté activa. No puedes copiar, revender, descompilar ni crear obras derivadas del sistema.",
        ],
      },
      {
        title: "10. Limitación de responsabilidad",
        paragraphs: [
          "Aventra procura mantener la plataforma operativa, segura y disponible de manera continua. No obstante, ningún sistema informático está exento de errores, interrupciones o fallas. En consecuencia, el servicio se presta en las condiciones en que se encuentra disponible, con los compromisos expresamente establecidos en estos documentos, incluido el nivel de disponibilidad previsto en el Acuerdo de Nivel de Servicio, sin garantía de funcionamiento ininterrumpido ni de adecuación a las necesidades particulares de cada negocio.",
          "En la máxima medida permitida por la legislación aplicable, Aventra no será responsable por:",
        ],
        list: [
          "El lucro cesante, la pérdida de ventas, ingresos, clientela u oportunidades de negocio, así como cualquier daño indirecto, incidental o consecuente, aun cuando se derive de una interrupción del servicio.",
          "Las multas, recargos, intereses o sanciones impuestos por la DGII o por cualquier otra autoridad que tengan su origen en información registrada de forma incorrecta o incompleta por el Cliente o sus usuarios, tales como un RNC erróneo, un tipo de comprobante inadecuado o una configuración tributaria incorrecta.",
          "Las facturas emitidas sin comprobante fiscal electrónico durante el período en que el Cliente haya mantenido desactivada la facturación electrónica.",
          "Las fallas, demoras o interrupciones atribuibles a servicios de terceros fuera de su control, incluidos la DGII, el proveedor de servicios de facturación electrónica, los procesadores de pago, los servicios de correo electrónico, el proveedor de internet del Cliente o sus equipos.",
          "Las actuaciones realizadas dentro de la cuenta por los usuarios creados por el Cliente o por cualquier persona que acceda con sus credenciales.",
          "Las decisiones adoptadas por el Cliente con base en la información o los reportes generados por la plataforma sin la debida validación de su asesor contable o fiscal.",
        ],
        after: [
          "Corresponde al Cliente verificar la exactitud de sus facturas y comprobantes antes de emitirlos, mantener actualizados sus datos fiscales y custodiar las credenciales de acceso de sus usuarios.",
          "En caso de que Aventra resulte responsable por un daño atribuible a la prestación del servicio, su responsabilidad total y acumulada frente al Cliente, por todos los reclamos, se limitará al monto efectivamente pagado por el Cliente por el servicio durante los tres (3) meses anteriores al hecho que dio origen al reclamo. A modo ilustrativo, si la suscripción es de RD$2,000 mensuales, el monto máximo sería de RD$6,000.",
          "La presente limitación no afecta las obligaciones de pago del Cliente y no será aplicable en aquellos supuestos en que la legislación vigente no permita limitar o excluir la responsabilidad.",
        ],
      },
      {
        title: "11. Cambios a estos términos",
        paragraphs: [
          "Aventra podrá modificar estos términos y las demás políticas que regulan el servicio en cualquier momento y sin previo aviso. Las modificaciones entrarán en vigor desde su publicación y serán notificadas al Cliente por correo electrónico.",
          "Al acceder a la plataforma después de una modificación, se solicitará al Cliente la aceptación expresa de la versión vigente, de la cual quedará constancia. El uso continuado del servicio implica la aceptación de los términos modificados. Si el Cliente no está de acuerdo con ellos, podrá cancelar su suscripción conforme a la Política de reembolsos y cancelaciones.",
        ],
      },
      {
        title: "12. Ley aplicable",
        paragraphs: [
          "Estos términos se rigen por las leyes de la República Dominicana, incluida la Ley 126-02 sobre Comercio Electrónico, Documentos y Firmas Digitales. Cualquier controversia se someterá a los tribunales de Santo Domingo, Distrito Nacional.",
        ],
      },
    ],
  },

  {
    slug: "privacidad",
    title: "Política de privacidad",
    short: "Privacidad",
    intro: `Esta política explica qué datos recopila Aventra, para qué los usa, con quién los comparte y cómo los protege, conforme a la Ley 172-13 sobre Protección de Datos de Carácter Personal de la República Dominicana. El responsable del tratamiento es ${I.companyName}, titular de la marca Aventra.`,
    sections: [
      {
        title: "1. Datos que recopilamos",
        list: [
          "Datos de la cuenta: nombre de la empresa, RNC, teléfono, dirección y logo; nombre, correo y rol de cada usuario.",
          "Datos de tu negocio: clientes (nombre, RNC o cédula, correo, teléfono, dirección), productos, facturas, ventas, cobros, gastos, compras e inventario.",
          "Datos fiscales: secuencias de e-NCF, certificado digital y credenciales del proveedor de facturación electrónica.",
          "Datos de pago de la suscripción: los procesa Stripe. Aventra no recibe ni guarda los datos de tu tarjeta; solo recibe el estado de la suscripción y de los pagos.",
          "Datos de actividad: registro de las acciones importantes dentro del sistema (quién hizo qué y cuándo), para seguridad y auditoría.",
          "Datos técnicos: la dirección IP se usa de forma temporal para limitar los intentos de inicio de sesión y frenar ataques. Cuando se desactiva la facturación electrónica, la IP y el navegador del usuario se guardan como constancia.",
        ],
      },
      {
        title: "2. Para qué los usamos",
        list: [
          "Prestarte el servicio: emitir y enviar tus comprobantes, mostrar tus reportes y guardar tu información.",
          "Cobrar la suscripción y avisarte de pagos, vencimientos y cambios del servicio.",
          "Proteger tu cuenta: detectar accesos sospechosos, intentos de fraude y abusos.",
          "Darte soporte cuando nos lo pidas.",
        ],
        after: [
          "No vendemos tus datos ni los de tus clientes, y no los usamos para publicidad de terceros.",
        ],
      },
      {
        title: "3. Con quién los compartimos",
        list: [
          "La DGII: los comprobantes electrónicos que emites, como lo exige la ley.",
          "El proveedor de servicios de facturación electrónica: para firmar y transmitir tus e-CF a la DGII.",
          "Stripe: para procesar los pagos de la suscripción.",
          "Brevo: para enviar correos del sistema (verificación de cuenta, recuperación de contraseña, envío de facturas a tus clientes).",
          "El proveedor de servidores donde se aloja Aventra.",
          "Autoridades competentes, solo cuando una ley o una orden judicial lo exija.",
        ],
        after: [
          "Cada proveedor recibe solo los datos necesarios para su función.",
        ],
      },
      {
        title: "4. Protección de acceso",
        paragraphs: [
          "Aventra aplica medidas técnicas y organizativas razonables, acordes con los estándares de la industria, para proteger la información frente a accesos no autorizados, pérdida, alteración o divulgación. Entre ellas:",
        ],
        list: [
          "Almacenamiento seguro de contraseñas mediante algoritmos de cifrado irreversibles. Las contraseñas no se guardan en texto legible y no pueden ser consultadas por el personal de Aventra.",
          "Sesiones de uso con vigencia limitada, que se cierran automáticamente tras un período determinado.",
          "Control de acceso basado en roles, que restringe a cada usuario las funciones y la información que corresponden a su perfil, según la configuración establecida por el Cliente.",
          "Separación lógica de la información de cada empresa, de modo que ningún cliente pueda acceder a los datos de otro.",
          "Mecanismos de prevención de accesos no autorizados y de intentos reiterados de ingreso, así como la verificación del correo electrónico al crear la cuenta.",
          "Cifrado de los certificados digitales y de las credenciales fiscales almacenadas en la plataforma.",
          "Transmisión de datos mediante conexiones cifradas y controles para prevenir la inyección de código malicioso.",
          "Registro de las operaciones relevantes con fines de auditoría y seguridad.",
        ],
        after: [
          "Aventra revisa y actualiza estas medidas de forma periódica. Por razones de seguridad, no se divulgan los detalles técnicos de su implementación.",
        ],
      },
      {
        title: "5. Respaldos y recuperación",
        list: [
          `Frecuencia: las bases de datos se respaldan de forma automática ${I.backupFrequency}.`,
          `Conservación: se guardan los respaldos de los últimos ${I.backupRetention}.`,
          "Los respaldos se guardan cifrados y separados del servidor principal.",
          `Recuperación ante fallos: si el servidor o la base de datos fallan, el servicio se restaura desde el último respaldo válido. El objetivo es volver a estar en línea en un máximo de ${I.recoveryTimeHours} horas, con una pérdida máxima de ${I.recoveryPointHours} horas de datos.`,
          "Los comprobantes ya aceptados por la DGII también quedan registrados en el proveedor de facturación electrónica y en la DGII, por lo que pueden consultarse aun en caso de falla.",
          "Probamos la restauración de respaldos de forma periódica para confirmar que funcionan.",
        ],
      },
      {
        title: "6. Cuánto tiempo guardamos los datos",
        paragraphs: [
          `Mientras tu cuenta esté activa. Si cancelas, los conservamos ${I.dataRetentionDays} días por si decides volver o pedir una copia; después pueden eliminarse, salvo lo que debamos guardar por ley (por ejemplo, registros de facturación de tu suscripción).`,
        ],
      },
      {
        title: "7. Tus derechos",
        paragraphs: [
          `Según la Ley 172-13 puedes pedir acceso a tus datos, corregirlos, cancelarlos u oponerte a su uso. Escríbenos a ${I.email}; respondemos en un plazo máximo de 10 días hábiles. Ten en cuenta que no podemos borrar comprobantes que ya fueron enviados a la DGII.`,
          "Si registras datos de tus clientes, tú eres el responsable de esos datos frente a ellos y Aventra actúa como encargado del tratamiento, siguiendo tus instrucciones.",
        ],
      },
      {
        title: "8. Cookies",
        paragraphs: [
          "Aventra usa solo las cookies y el almacenamiento del navegador necesarios para mantener tu sesión y tus preferencias (idioma, empresa seleccionada). No usamos cookies de publicidad.",
        ],
      },
      {
        title: "9. Incidentes de seguridad",
        paragraphs: [
          "Si ocurre un incidente que afecte tus datos, te avisaremos sin demora indebida, explicando qué pasó, qué datos se vieron afectados y qué medidas tomamos.",
        ],
      },
    ],
  },

  {
    slug: "uso-aceptable",
    title: "Política de uso aceptable",
    short: "Uso aceptable",
    intro: "Esta política define qué no se permite hacer con Aventra. Existe para proteger a todos los clientes, la estabilidad del servicio y el cumplimiento de la ley. Forma parte de los Términos y condiciones.",
    sections: [
      {
        title: "1. Prohibiciones",
        paragraphs: ["No está permitido usar Aventra para:"],
        list: [
          "Emitir facturas o comprobantes falsos, simulados o por operaciones que no existieron.",
          "Cometer fraude o evasión fiscal: alterar montos o impuestos para engañar a la DGII, usar RNC o e-NCF de terceros, vender o prestar comprobantes, o emitir a nombre de otra empresa sin autorización.",
          "Registrar una empresa o un RNC que no te pertenece o que no estás autorizado a representar.",
          "Desactivar la facturación electrónica para emitir ventas sin el comprobante fiscal que exige la ley.",
          "Subir archivos maliciosos (virus, malware, scripts) o archivos que no correspondan a la función del sistema.",
          "Intentar vulnerar el sistema: buscar fallas de seguridad, acceder a datos de otras empresas, saltarse los permisos de tu rol, hacer ingeniería inversa o descompilar el código.",
          "Sobrecargar el servicio: ataques de denegación de servicio, uso de robots o programas que hagan peticiones masivas, o pruebas de carga sin autorización.",
          "Compartir cuentas o vender el acceso a terceros.",
          "Guardar o enviar contenido ilegal, o usar el sistema para lavado de activos u otras actividades prohibidas por la ley dominicana.",
        ],
      },
      {
        title: "2. Reporte de fallas de seguridad",
        paragraphs: [
          `Si encuentras una falla de seguridad, escríbenos a ${I.email} sin explotarla ni divulgarla. Investigar de buena fe y avisarnos no se considera un incumplimiento.`,
        ],
      },
      {
        title: "3. Suspensión y cancelación de cuentas",
        paragraphs: [
          "Podemos suspender, bloquear o cancelar una cuenta, total o parcialmente, cuando:",
        ],
        list: [
          "Incumpla esta política o los Términos y condiciones.",
          "Ponga en riesgo la seguridad, la estabilidad o el rendimiento del servidor o de otros clientes.",
          "Exista indicio razonable de fraude, de uso ilegal o de suplantación de identidad.",
          "Lo ordene una autoridad competente.",
        ],
      },
      {
        title: "4. Cómo se aplica",
        list: [
          "Cuando sea posible, te avisaremos antes y te daremos un plazo para corregir.",
          "Si el riesgo es grave o urgente (ataque en curso, fraude evidente), podemos suspender de inmediato y avisarte después.",
          "Una suspensión por incumplimiento no da derecho a reembolso ni a créditos del SLA.",
          "Si hay indicios de delito, podemos conservar la información necesaria y entregarla a las autoridades según la Ley 53-07 sobre Crímenes y Delitos de Alta Tecnología y demás leyes aplicables.",
        ],
      },
    ],
  },

  {
    slug: "reembolsos",
    title: "Política de reembolsos y cancelaciones",
    short: "Reembolsos",
    intro: "Esta política explica cómo cancelar tu suscripción y por qué los pagos no son reembolsables.",
    sections: [
      {
        title: "1. No hay reembolsos",
        paragraphs: [
          "Todos los pagos de Aventra son finales y no reembolsables. Esto incluye:",
        ],
        list: [
          "Pagos mensuales y anuales.",
          "Períodos usados parcialmente o no usados.",
          "Cambios a un plan menor durante el período.",
          "Cuentas suspendidas o canceladas por incumplir la Política de uso aceptable.",
          "Cargos por renovación automática que no se cancelaron a tiempo.",
        ],
        after: [
          "Por eso ofrecemos 15 días de prueba gratis: para que conozcas el sistema antes de pagar.",
        ],
      },
      {
        title: "2. Cómo cancelar",
        list: [
          "Puedes cancelar en cualquier momento desde la sección de facturación de tu cuenta (usuario Master) o escribiéndonos.",
          "La cancelación evita el siguiente cobro. Mantienes el acceso hasta el final del período que ya pagaste.",
          "Para evitar la renovación, cancela antes de la fecha de renovación.",
          "Si cancelas durante la prueba gratis, no se te cobra nada.",
        ],
      },
      {
        title: "3. Después de cancelar",
        paragraphs: [
          `Al terminar el período pagado, la cuenta pasa a inactiva y no podrás emitir comprobantes. Tus datos se conservan ${I.dataRetentionDays} días por si decides reactivarla; después pueden eliminarse. Antes de cancelar, descarga los reportes que necesites.`,
          "Los comprobantes que ya fueron aceptados por la DGII siguen siendo válidos y pueden consultarse en la DGII.",
        ],
      },
      {
        title: "4. Cobros por error",
        paragraphs: [
          `Si recibes un cobro duplicado o un cobro por un error técnico de nuestra parte, escríbenos a ${I.email} dentro de los 30 días siguientes. Ese caso no se considera un reembolso: corregimos el error devolviendo el monto cobrado de más.`,
        ],
      },
    ],
  },

  {
    slug: "sla",
    title: "Acuerdo de Nivel de Servicio (SLA)",
    short: "SLA",
    intro: "Este acuerdo define la disponibilidad que Aventra se compromete a ofrecer, los tiempos de soporte y lo que recibes si no se cumple.",
    sections: [
      {
        title: "1. Disponibilidad garantizada",
        paragraphs: [
          `Aventra estará disponible al menos el ${I.uptime} del tiempo de cada mes calendario. Eso equivale a un máximo aproximado de 3 horas y 39 minutos sin servicio al mes.`,
          "Se considera que el servicio no está disponible cuando ningún usuario puede iniciar sesión o usar los módulos principales (facturación, caja o inventario) por causas atribuibles a Aventra.",
        ],
      },
      {
        title: "2. Lo que no cuenta como caída",
        list: [
          "Mantenimientos programados avisados con al menos 48 horas de anticipación, que se harán preferiblemente de noche o en fines de semana.",
          "Caídas, lentitud o intermitencias de la DGII o del proveedor de facturación electrónica. Durante esas caídas Aventra sigue funcionando y reenvía los comprobantes automáticamente cuando el servicio vuelve.",
          "Fallas de Stripe, Brevo u otros servicios de terceros.",
          "Problemas de tu conexión a internet, de tus equipos o de tu navegador.",
          "Suspensiones por falta de pago o por incumplir la Política de uso aceptable.",
          "Casos de fuerza mayor: desastres naturales, fallas eléctricas generales, ataques masivos a la infraestructura de internet o actos de autoridad.",
        ],
      },
      {
        title: "3. Soporte",
        paragraphs: [
          `Horario: ${I.supportHours}. Canal: ${I.email}.`,
        ],
        table: {
          head: ["Prioridad", "Ejemplo", "Primera respuesta"],
          rows: [
            ["Crítica", "No se puede entrar al sistema o no se puede facturar", "2 horas hábiles"],
            ["Alta", "Un módulo importante falla y no hay forma de evitarlo", "8 horas hábiles"],
            ["Normal", "Dudas de uso, errores menores, configuración", "1 día hábil"],
            ["Baja", "Sugerencias y mejoras", "3 días hábiles"],
          ],
        },
      },
      {
        title: "4. Respaldos",
        paragraphs: [
          `Los datos se respaldan ${I.backupFrequency} y se conservan ${I.backupRetention}. Ante una falla grave, el objetivo es restaurar el servicio en un máximo de ${I.recoveryTimeHours} horas con una pérdida máxima de ${I.recoveryPointHours} horas de datos. Los detalles están en la Política de privacidad.`,
        ],
      },
      {
        title: "5. Compensación por incumplimiento",
        paragraphs: [
          "Si en un mes la disponibilidad queda por debajo de lo garantizado, recibes días de servicio gratis en tu siguiente renovación:",
        ],
        table: {
          head: ["Disponibilidad del mes", "Crédito"],
          rows: [
            ["Menos de 99.5 % y hasta 99.0 %", "3 días de servicio"],
            ["Menos de 99.0 % y hasta 95.0 %", "7 días de servicio"],
            ["Menos de 95.0 %", "15 días de servicio"],
          ],
        },
        list: [
          `Para recibirlo, escríbenos a ${I.email} dentro de los 30 días siguientes al mes afectado, con las fechas y horas del problema.`,
          "Los créditos se aplican como días de servicio, no se pagan en dinero y no se pueden transferir. Ver la Política de reembolsos y cancelaciones.",
          "El crédito máximo por mes es de 15 días.",
          "Los créditos son la única compensación por incumplir este SLA.",
        ],
      },
      {
        title: "6. Avisos",
        paragraphs: [
          "Avisamos de los mantenimientos y de las caídas importantes por correo o dentro del sistema. Cuando la DGII presenta intermitencias, Aventra lo indica con un aviso dentro de la aplicación.",
        ],
      },
    ],
  },
];
