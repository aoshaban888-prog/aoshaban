/* الموارد البشرية ← الخطابات
   - templates with {{fields}} build the letter; the letter itself is then editable on the A4 paper with a toolbar
     (fonts, sizes, colors, alignment, lists, tables, header and footer)
   - letterheads (الكليشات): an A4 background image, margins, header and footer text, and a date frame image
     whose day, dates and number are written inside it
   - print / save as PDF, and a log of issued letters with an outgoing number (001/1448, restarting each Hijri year)
   Firestore: hrTemplates, hrLetters, hrHeads, hrMeta/counter, hrMeta/templates */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clean = h => window.DOMPurify ? DOMPurify.sanitize(h || "", { ADD_ATTR: ["contenteditable"] }) : (h || "");
  const FIELD_RX = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const ASSOC_FIELD = "اسم الجمعية", RECIP = "الجهة الموجه لها";
  const AUTO = new Set([ASSOC_FIELD, "صفة المعتمد", "اسم المعتمد"]);
  const CATS = ["التعريف والشهادات", "الدعم والمخاطبات", "التوظيف", "الانضباط وانتهاء الخدمة", "أخرى"];
  const SUFFIXES = ["المحترمين", "المكرمين", "وفقهم الله", "حفظهم الله", "المحترم", "حفظه الله", ""];
  const PREFIXES = [["السادة", "المحترمين"], ["سعادة", "المحترم"], ["معالي", "المحترم"], ["فضيلة", "حفظه الله"], ["المكرم", "المحترم"], ["", ""]];
  const TPL_VERSION = 6;
  const HELLO = "السلام عليكم ورحمة الله وبركاته، وبعد:";
  // the closing line is a field with a list of phrases, like the recipient
  const CLOSING = "عبارة الختام";
  const CLOSINGS = ["وتقبلوا وافر التحية والتقدير،،", "نشكر تعاونكم معنا،،", "والله يحفظكم ويرعاكم،،", "شاكرين لكم،،", "شاكرين ومقدرين لكم تعاونكم، سائلين المولى أن يحفظكم ويرعاكم.", "هذا وللأهمية،،", ""];
  const THANKS = `{{${CLOSING}}}`;

  const DEFAULT_TEMPLATES = [
    { order: 1, category: "التعريف والشهادات", title: "تعريف بالراتب", body:
`{{الجهة الموجه لها}}

${HELLO}

تشهد {{اسم الجمعية}} بأن الموظف/ـة {{اسم الموظف}}، {{الجنسية}} الجنسية، ويحمل هوية رقم {{رقم الهوية}}، يعمل لديها بوظيفة {{المسمى الوظيفي}} منذ تاريخ {{تاريخ التعيين}}، ولا يزال على رأس العمل حتى تاريخه.

ويتقاضى راتباً شهرياً إجمالياً قدره {{إجمالي الراتب}} ريال، تفصيله: الراتب الأساسي {{الراتب الأساسي}} ريال، والبدلات {{البدلات}} ريال.

وقد أُعطي هذا التعريف بناءً على طلبه، دون أدنى مسؤولية على الجمعية.

${THANKS}` },
    { order: 2, category: "التعريف والشهادات", title: "تعريف بدون راتب", body:
`{{الجهة الموجه لها}}

${HELLO}

تشهد {{اسم الجمعية}} بأن الموظف/ـة {{اسم الموظف}}، {{الجنسية}} الجنسية، ويحمل هوية رقم {{رقم الهوية}}، يعمل لديها بوظيفة {{المسمى الوظيفي}} منذ تاريخ {{تاريخ التعيين}}، ولا يزال على رأس العمل حتى تاريخه.

وقد أُعطي هذا التعريف بناءً على طلبه، دون أدنى مسؤولية على الجمعية.

${THANKS}` },
    { order: 3, category: "التعريف والشهادات", title: "شهادة خبرة", body:
`تشهد {{اسم الجمعية}} بأن {{اسم الموظف}}، {{الجنسية}} الجنسية، ويحمل هوية رقم {{رقم الهوية}}، قد عمل لديها بوظيفة {{المسمى الوظيفي}} خلال الفترة من {{تاريخ التعيين}} إلى {{تاريخ انتهاء الخدمة}}.

وكان خلال فترة عمله مثالاً للجد والانضباط وحسن التعامل، وقد أدّى المهام الموكلة إليه على الوجه المطلوب.

وقد أُعطيت له هذه الشهادة بناءً على طلبه دون أدنى مسؤولية على الجمعية، متمنين له دوام التوفيق والسداد.` },
    { order: 4, since: 2, category: "التعريف والشهادات", title: "إلى من يهمه الأمر", body:
`إلى من يهمه الأمر

${HELLO}

تفيد {{اسم الجمعية}} بأن {{موضوع الإفادة}}.

وقد أُعطيت هذه الإفادة بناءً على طلب صاحب الشأن، دون أدنى مسؤولية على الجمعية.

${THANKS}` },
    { order: 5, since: 2, category: "الدعم والمخاطبات", title: "طلب دعم عيني", v4: true, body:
`{{الجهة الموجه لها}}

${HELLO}

تهديكم {{اسم الجمعية}} أطيب التحيات، وتتقدم لكم بوافر الشكر والتقدير على دعمكم اللامحدود للقطاع غير الربحي، ودوركم المتميز والملموس في خدمة المجتمع.

وتفخر الجمعية بما حققته من إنجازات متتالية، إذ حصلت على:
{{إنجازات الجمعية|المركز الأول: في جائزة التنمية الشبابية على مستوى المملكة.
المركز الثاني: في جائزة الابتكار الشبابي على مستوى المملكة.
المركز الرابع: في جائزة العاملين مع الشباب على مستوى المملكة.}}

وتواصل الجمعية رسالتها في {{رسالة الجمعية|تنمية قدرات الشباب ومهاراتهم، من خلال برامج ومبادرات نوعية تخدم بها جميع الشباب}}.

ويأتي في مقدمتها برنامج «{{اسم البرنامج|رحلات مسارات}}»، وهو {{وصف البرنامج|مبادرة للشباب المتفوقين تهدف إلى إثرائهم معرفيًا ومهاريًا وقيميًا، عبر رحلات اجتماعية خارج جدة تتضمن برامج متنوعة}}. وضمن البرنامج تنظّم الجمعية {{النشاط|رحلة إلى المدينة المنورة}} من {{يوم وتاريخ البداية}} إلى {{يوم وتاريخ النهاية}}، بمشاركة {{عدد المستفيدين}} مستفيداً و{{عدد المشرفين}} مشرفين (بإجمالي {{إجمالي المشاركين}} مشاركاً).

نأمل من سعادتكم التكرّم بدعم {{الدعم المطلوب|المرفق (السكن) للمشاركين طوال أيام الرحلة}}.

{{عبارة الختام|شاكرين ومقدرين لكم تعاونكم، سائلين المولى أن يحفظكم ويرعاكم.}}` },
    { order: 6, since: 2, category: "الدعم والمخاطبات", title: "طلب دعم مشروع", body:
`{{الجهة الموجه لها}}

${HELLO}

يسر {{اسم الجمعية}} أن تتقدم إليكم بطلب دعم مشروع «{{اسم المشروع}}»، الذي يهدف إلى {{هدف المشروع}}، ويستفيد منه {{عدد المستفيدين}} مستفيداً، بتكلفة إجمالية قدرها {{تكلفة المشروع}} ريال، ومدة تنفيذ {{مدة التنفيذ}}.

ومرفق لكم ملف المشروع متضمناً تفاصيله وميزانيته ومؤشرات قياس أثره.

وتأمل الجمعية أن يحظى المشروع بدعمكم الكريم، شاكرين لكم حرصكم على دعم العمل الخيري.

${THANKS}` },
    { order: 7, category: "التوظيف", title: "عرض وظيفي", body:
`المكرم/ {{اسم الموظف}}                                    المحترم

${HELLO}

يسر {{اسم الجمعية}} أن تقدم لكم عرضها للعمل لديها بوظيفة {{المسمى الوظيفي}}، وفق الشروط التالية:

١. الراتب الأساسي: {{الراتب الأساسي}} ريال شهرياً.
٢. بدل السكن: {{بدل السكن}} ريال شهرياً.
٣. بدل النقل: {{بدل النقل}} ريال شهرياً.
٤. مدة العقد: {{مدة العقد}}، تبدأ من تاريخ المباشرة.
٥. فترة التجربة: تسعون يوماً وفق نظام العمل.
٦. تاريخ المباشرة المتوقع: {{تاريخ المباشرة}}.

نأمل إفادتنا بموافقتكم على هذا العرض في موعد أقصاه {{آخر موعد للرد}}، ويُعد العرض لاغياً بعد ذلك.

${THANKS}` },
    { order: 8, category: "التوظيف", title: "قرار تعيين", body:
`إن {{صفة المعتمد}}، بناءً على الصلاحيات المخولة له، وعلى ما تقتضيه مصلحة العمل،

يقرر ما يلي:

أولاً: تعيين {{اسم الموظف}}، هوية رقم {{رقم الهوية}}، بوظيفة {{المسمى الوظيفي}}، براتب أساسي قدره {{الراتب الأساسي}} ريال شهرياً، اعتباراً من تاريخ {{تاريخ المباشرة}}.

ثانياً: يخضع الموظف لفترة تجربة مدتها تسعون يوماً وفق نظام العمل.

ثالثاً: يُبلّغ هذا القرار لمن يلزم لإنفاذه.` },
    { order: 9, category: "التوظيف", title: "مباشرة عمل", body:
`نفيد بأن الموظف/ـة {{اسم الموظف}}، هوية رقم {{رقم الهوية}}، قد باشر عمله لدى {{اسم الجمعية}} بوظيفة {{المسمى الوظيفي}} اعتباراً من تاريخ {{تاريخ المباشرة}}.

وعليه جرى التوقيع.` },
    { order: 10, category: "الانضباط وانتهاء الخدمة", title: "لفت نظر", body:
`المكرم/ {{اسم الموظف}}                                    المحترم
الوظيفة: {{المسمى الوظيفي}}

${HELLO}

نود لفت نظركم إلى ما بدر منكم بتاريخ {{تاريخ المخالفة}}، وهو: {{وصف المخالفة}}، مما يتعارض مع لائحة تنظيم العمل المعتمدة في الجمعية.

ونأمل منكم الالتزام وعدم تكرار ذلك مستقبلاً، علماً بأن تكرار المخالفة يعرّضكم للجزاءات المنصوص عليها في اللائحة.

والله الموفق،` },
    { order: 11, category: "الانضباط وانتهاء الخدمة", title: "إنذار كتابي", body:
`المكرم/ {{اسم الموظف}}                                    المحترم
الوظيفة: {{المسمى الوظيفي}}

${HELLO}

إشارة إلى ما بدر منكم بتاريخ {{تاريخ المخالفة}}، وهو: {{وصف المخالفة}}، وبعد الاطلاع على إفادتكم، فإن الجمعية توجه إليكم بموجب هذا الخطاب الإنذار الكتابي {{رقم الإنذار}}، وفق لائحة تنظيم العمل المعتمدة.

ونهيب بكم الالتزام التام بأنظمة العمل ولوائحه، علماً بأن تكرار المخالفة يعرّضكم لجزاء أشد.

والله الموفق،` },
    { order: 12, category: "الانضباط وانتهاء الخدمة", title: "قبول استقالة", body:
`المكرم/ {{اسم الموظف}}                                    المحترم

${HELLO}

إشارة إلى استقالتكم المقدمة بتاريخ {{تاريخ تقديم الاستقالة}}، نفيدكم بقبولها، على أن يكون آخر يوم عمل لكم {{تاريخ انتهاء الخدمة}}، وستُصرف مستحقاتكم النظامية وفق نظام العمل بعد إخلاء طرفكم.

شاكرين لكم ما قدمتموه خلال فترة عملكم، ومتمنين لكم التوفيق.` },
    { order: 13, category: "الانضباط وانتهاء الخدمة", title: "إنهاء خدمة", body:
`المكرم/ {{اسم الموظف}}                                    المحترم
الوظيفة: {{المسمى الوظيفي}}

${HELLO}

نشعركم بإنهاء خدمتكم لدى {{اسم الجمعية}} اعتباراً من تاريخ {{تاريخ انتهاء الخدمة}}، وذلك {{سبب الإنهاء}}، استناداً إلى المادة {{رقم المادة}} من نظام العمل.

وستُصرف مستحقاتكم النظامية بعد إخلاء طرفكم وتسليم ما بعهدتكم.

والله الموفق،` },
  ];

  let db = null, me = "", templates = [], letters = [], heads = [], seeding = false, migrated = false;
  const SIGN_KEY = "app-hr-sign", HEAD_KEY = "app-hr-head";
  let sign = { name: "", role: "" };
  try { sign = { ...sign, ...JSON.parse(localStorage.getItem(SIGN_KEY) || "{}") }; } catch {}
  const values = {};
  let manual = false, showHdr = true, showFtr = true;
  // what this user may do here (js/requests.js → HRLetters.setPerms); all allowed until known
  let P = { submit: true, issue: true, editText: true, editIssued: true, viewLog: true, deleteLog: true, templates: true, heads: true, seal: true, pdf: true, printDraft: true, sign: true, admin: true };
  // the signer an admin sets for everyone (settings/letters); users without «sign» always use it
  let signShared = null, signSaveT = null;
  function useSharedSign(){
    if (!signShared || P.sign) return;
    $("hrSignRole").value = signShared.signRole || ""; $("hrSignName").value = signShared.signName || "";
    renderPaper();
  }
  let editingLetter = null; // an issued letter opened from the log: saving updates it and keeps its number
  // signature and stamp images, shared by all letters (Firestore hrMeta/seal)
  // positions are millimetres from the page's top-left corner
  // they follow the signer's name: the signature right under it, the stamp beside it;
  // moving them by hand stores only the offset from there (sigDX/sigDY, stampDX/stampDY in mm)
  let seal = { sig: "", stamp: "", sigH: 18, stampW: 32, sigDX: 0, sigDY: 0, stampDX: 0, stampDY: 0 };
  const PX_MM = 96 / 25.4;

  /* ---------- dates ---------- */
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDay = s => s ? new Date(s + "T12:00:00") : new Date();
  const hijri = d => new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "2-digit", month: "2-digit", year: "numeric" }).format(d).replace(/\s*هـ$/, "");
  const greg = d => `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
  const weekday = d => new Intl.DateTimeFormat("ar-SA", { weekday: "long" }).format(d);
  const hijriYear = d => +new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { year: "numeric" }).format(d).replace(/\D/g, "");
  const fmtDateField = s => { const d = new Date(s + "T12:00:00"); return isNaN(d) ? s : `${hijri(d)} هـ الموافق ${greg(d)} م`; };

  /* ---------- dynamic templates (a template with a schema) ----------
     A template may carry `schema`: { ctxField, contexts: [{ id, label, body, html }], sections: [{ id, label }],
     fields: [{ id, label, type, def, help, req, contexts: [ids], cond, source, cols, options, after, section, addLabel }] }.
     - The context chosen in «سياق الخطاب» picks the letter's wording; only the fields of that context are shown.
     - Field types: text, long, number, hdate, gdate (with the day's name), select, toggle, repeat (a list), table
       (البيان / التفاصيل), assoc (pick an association: its saved details fill the fields that name a source).
     - In the wording, [[if X]]…[[/if]] shows its text only when X has a value (X&Y both, X|Y either, !X not);
       a paragraph made only of an optional field hides with it. Hidden parts are only hidden, so hand edits stay.
     Letters saved before keep their own saved page. */
  const DYN_CTX_FIELD = "سياق الخطاب";
  const LIC = "[[if الجهة المشرفة&رقم الترخيص]]ونحيطكم علمًا بأن الجمعية مرخصة من {{الجهة المشرفة}}، بموجب الترخيص رقم ({{رقم الترخيص}}).[[/if]]";
  const GREET = "تهديكم {{اسم الجمعية}} أطيب التحيات، وتتقدم إليكم بوافر الشكر والتقدير على دعمكم المستمر للقطاع غير الربحي، ودوركم المتميز والملموس في خدمة المجتمع.";
  const ACH = "[[if إدراج إنجازات الجمعية&إنجازات الجمعية]]وتفخر الجمعية بما حققته من إنجازات متتالية، إذ حصلت على:[[/if]]\n\n{{إنجازات الجمعية}}";
  const VEH_TAIL = "[[if إدراج بيانات السائق والمركبة&بيانات السائق والمركبة]]، وفق البيانات التالية:[[/if]][[if !إدراج بيانات السائق والمركبة|!بيانات السائق والمركبة]].[[/if]]";
  const TOWHOM_GENERAL_OLD = `إلى من يهمه الأمر\n\n${HELLO}\n\nتفيد {{اسم الجمعية}} بأن {{موضوع الإفادة}}.\n\nوقد أُعطيت هذه الإفادة بناءً على طلب صاحب الشأن، دون أدنى مسؤولية على الجمعية.\n\n${THANKS}`;
  const DYN_TOWHOM = {
    ctxField: DYN_CTX_FIELD,
    contexts: [
      { id: "general", label: "إفادة عامة", body: `${HELLO}\n\nتفيد {{اسم الجمعية}} بأن {{موضوع الإفادة}}[[if اسم المستفيد]]، وذلك بخصوص {{اسم المستفيد}}[[/if]][[if رقم الهوية]]، هوية رقم ({{رقم الهوية}})[[/if]].\n\n{{تفاصيل الإفادة}}\n\nوقد أُعطيت هذه الإفادة [[if الغرض من الإفادة]]لغرض {{الغرض من الإفادة}}، [[/if]]بناءً على طلب صاحب الشأن، دون أدنى مسؤولية على الجمعية.\n\n${THANKS}` },
      { id: "trip", label: "تسهيل مهمة رحلة", body: `${HELLO}\n\n${GREET}\n\n${LIC}\n\n{{نبذة عن الجمعية}}\n\n${ACH}\n\n{{مقدمة الخطاب}}\n\nويأتي في مقدمتها برنامج «{{اسم البرنامج}}»، وهو {{نبذة عن البرنامج}}[[if الفئة المستهدفة]]، ويستهدف {{الفئة المستهدفة}}[[/if]][[if أهداف البرنامج]]، ويهدف إلى {{أهداف البرنامج}}[[/if]].\n\nوضمن أنشطة البرنامج، تنظم الجمعية رحلة من {{مدينة الانطلاق}} إلى {{وجهة الرحلة}}، خلال الفترة من {{تاريخ بداية الرحلة}} إلى {{تاريخ نهاية الرحلة}}[[if عدد المشاركين]]، بمشاركة ({{عدد المشاركين}}) مشاركاً[[/if]][[if اسم مشرف الرحلة]]، بإشراف {{اسم مشرف الرحلة}}[[/if]][[if رقم التواصل]] (جوال: {{رقم التواصل}})[[/if]]، [[if الغرض من الخطاب]]وذلك بهدف {{الغرض من الخطاب}}، [[/if]]ونأمل منكم التكرم بتسهيل مهمة المشاركين وتقديم ما يلزم من تعاون${VEH_TAIL}\n\n{{بيانات السائق والمركبة}}\n\n${THANKS}` },
      { id: "team", label: "تسهيل مهمة فريق عمل", body: `${HELLO}\n\n${GREET}\n\n${LIC}\n\nونفيدكم بأن فريق «{{اسم الفريق}}» التابع للجمعية سيقوم بمهمة {{طبيعة المهمة}} في {{موقع تنفيذ المهمة}}، خلال الفترة من {{تاريخ بداية المهمة}} إلى {{تاريخ نهاية المهمة}}.\n\n[[if أعضاء الفريق]]ويضم الفريق كلاً من:[[/if]]\n\n{{أعضاء الفريق}}\n\nونأمل منكم التكرم بتسهيل مهمة الفريق[[if التسهيلات المطلوبة]] فيما يخص {{التسهيلات المطلوبة}}[[/if]]${VEH_TAIL}\n\n{{بيانات السائق والمركبة}}\n\n${THANKS}` },
      { id: "employee", label: "تسهيل مهمة موظف", body: `${HELLO}\n\n${GREET}\n\nونفيدكم بأن {{اسم الموظف}}[[if رقم الهوية]]، هوية رقم ({{رقم الهوية}})[[/if]]، يعمل لدى الجمعية بوظيفة {{المسمى الوظيفي}}، ومكلّف بمهمة {{طبيعة المهمة}} في {{موقع تنفيذ المهمة}}، خلال الفترة من {{تاريخ بداية المهمة}} إلى {{تاريخ نهاية المهمة}}.\n\nونأمل منكم التكرم بتسهيل مهمته[[if التسهيلات المطلوبة]] فيما يخص {{التسهيلات المطلوبة}}[[/if]] وتقديم ما يلزم من تعاون.\n\n${THANKS}` },
      { id: "intro", label: "التعريف بالجمعية", body: `${HELLO}\n\n${GREET}\n\n${LIC}\n\n{{نبذة عن الجمعية}}\n\n${ACH}\n\n{{مقدمة الخطاب}}\n\n[[if الغرض من الخطاب]]وقد أُعدّ هذا الخطاب لغرض {{الغرض من الخطاب}}.[[/if]]\n\n${THANKS}` },
      { id: "participation", label: "إثبات مشاركة", body: `${HELLO}\n\nتفيد {{اسم الجمعية}} بأن {{اسم المشارك}}[[if رقم الهوية]]، هوية رقم ({{رقم الهوية}})[[/if]]، قد شارك في {{البرنامج أو الفعالية}}[[if طبيعة المشاركة]] بصفته {{طبيعة المشاركة}}[[/if]]، وذلك بتاريخ {{تاريخ المشاركة}}.\n\nوقد أُعطيت هذه الإفادة [[if الغرض من الإفادة]]لغرض {{الغرض من الإفادة}}، [[/if]]بناءً على طلبه، دون أدنى مسؤولية على الجمعية.\n\n${THANKS}` },
      { id: "volunteer", label: "إثبات تطوع", body: `${HELLO}\n\nتفيد {{اسم الجمعية}} بأن {{اسم المتطوع}}[[if رقم الهوية]]، هوية رقم ({{رقم الهوية}})[[/if]]، قد تطوع لدى الجمعية في {{الفرصة التطوعية}}، بإجمالي ({{عدد الساعات التطوعية}}) ساعة تطوعية، اعتباراً من {{تاريخ بداية التطوع}}[[if تاريخ نهاية التطوع]] حتى {{تاريخ نهاية التطوع}}[[/if]].\n\nوقد أُعطيت هذه الإفادة [[if الغرض من الإفادة]]لغرض {{الغرض من الإفادة}}، [[/if]]بناءً على طلبه، دون أدنى مسؤولية على الجمعية.\n\n${THANKS}` },
      { id: "custom", label: "خطاب مخصص", body: `[[if عنوان الخطاب]]{{عنوان الخطاب}}[[/if]]\n\n${HELLO}\n\n{{المقدمة}}\n\n[[if موضوع الخطاب]]الموضوع: {{موضوع الخطاب}}[[/if]]\n\n{{محتوى الخطاب}}\n\n{{بيانات إضافية}}\n\n${THANKS}` },
    ],
    sections: [
      { id: "basic", label: "البيانات الأساسية" }, { id: "assoc", label: "بيانات الجمعية" }, { id: "intro", label: "مقدمة الخطاب" },
      { id: "ach", label: "إنجازات الجمعية" }, { id: "program", label: "بيانات البرنامج" }, { id: "trip", label: "بيانات الرحلة" },
      { id: "vehicle", label: "بيانات السائق والمركبة" }, { id: "details", label: "تفاصيل الخطاب" }, { id: "closing", label: "عبارة الختام" },
    ],
    fields: [
      { id: "اختيار الجمعية", label: "اختيار الجمعية من السجل", type: "assoc", section: "assoc", contexts: ["trip", "team", "intro", "employee"], help: "تُجلب بياناتها المسجلة (الترخيص، الجهة المشرفة، النبذة، الإنجازات) ويمكن تعديلها في هذا الخطاب فقط" },
      { id: "الجهة المشرفة", label: "الجهة المشرفة", type: "text", section: "assoc", contexts: ["trip", "team", "intro"], source: "supervisor" },
      { id: "رقم الترخيص", label: "رقم الترخيص", type: "text", section: "assoc", contexts: ["trip", "team", "intro"], source: "license" },
      { id: "نبذة عن الجمعية", label: "نبذة عن الجمعية", type: "long", section: "assoc", contexts: ["trip", "intro"], source: "about" },
      { id: "مقدمة الخطاب", label: "مقدمة الخطاب", type: "long", section: "intro", contexts: ["trip", "intro"], def: "وتواصل الجمعية رسالتها في تنمية قدرات الشباب ومهاراتهم، من خلال برامج ومبادرات نوعية تسهم في تمكينهم وتطوير قدراتهم." },
      { id: "إدراج إنجازات الجمعية", label: "إدراج إنجازات الجمعية", type: "toggle", section: "ach", contexts: ["trip", "intro"] },
      { id: "إنجازات الجمعية", label: "الإنجازات", type: "repeat", section: "ach", contexts: ["trip", "intro"], cond: "إدراج إنجازات الجمعية", source: "awards", addLabel: "إضافة إنجاز",
        cols: [{ k: "name", label: "اسم الجائزة" }, { k: "rank", label: "المركز المحقق" }, { k: "scope", label: "نطاق الجائزة" }, { k: "year", label: "سنة الحصول عليها", opt: true }] },
      { id: "اسم البرنامج", label: "اسم البرنامج", type: "text", section: "program", contexts: ["trip"], req: true },
      { id: "نبذة عن البرنامج", label: "نبذة عن البرنامج", type: "long", section: "program", contexts: ["trip"], req: true },
      { id: "الفئة المستهدفة", label: "الفئة المستهدفة", type: "text", section: "program", contexts: ["trip"] },
      { id: "أهداف البرنامج", label: "أهداف البرنامج", type: "long", section: "program", contexts: ["trip"] },
      { id: "مدينة الانطلاق", label: "مدينة الانطلاق", type: "text", section: "trip", contexts: ["trip"], req: true },
      { id: "وجهة الرحلة", label: "وجهة الرحلة", type: "text", section: "trip", contexts: ["trip"], req: true },
      { id: "تاريخ بداية الرحلة", label: "تاريخ بداية الرحلة", type: "hdate", section: "trip", contexts: ["trip"], req: true },
      { id: "تاريخ نهاية الرحلة", label: "تاريخ نهاية الرحلة", type: "hdate", section: "trip", contexts: ["trip"], req: true, after: "تاريخ بداية الرحلة" },
      { id: "عدد المشاركين", label: "عدد المشاركين", type: "number", section: "trip", contexts: ["trip"] },
      { id: "اسم مشرف الرحلة", label: "اسم مشرف الرحلة", type: "text", section: "trip", contexts: ["trip"] },
      { id: "رقم التواصل", label: "رقم التواصل", type: "text", section: "trip", contexts: ["trip"] },
      { id: "الغرض من الخطاب", label: "الغرض من الخطاب", type: "text", section: "trip", contexts: ["trip", "intro"] },
      { id: "إدراج بيانات السائق والمركبة", label: "إدراج بيانات السائق والمركبة", type: "toggle", section: "vehicle", contexts: ["trip", "team"] },
      { id: "بيانات السائق والمركبة", label: "السائقون والمركبات", type: "table", section: "vehicle", contexts: ["trip", "team"], cond: "إدراج بيانات السائق والمركبة", addLabel: "إضافة سائق أو مركبة", itemLabel: "السائق والمركبة",
        cols: [{ k: "name", label: "اسم سائق الحافلة" }, { k: "idno", label: "رقم الهوية", sensitive: true }, { k: "type", label: "نوع المركبة", opt: true }, { k: "plate", label: "رقم لوحة الحافلة" }, { k: "phone", label: "رقم التواصل", opt: true }] },
      // general
      { id: "موضوع الإفادة", label: "موضوع الإفادة", type: "long", section: "details", contexts: ["general"], req: true, help: "يُكمل جملة «تفيد الجمعية بأن …»" },
      { id: "اسم المستفيد", label: "اسم المستفيد", type: "text", section: "details", contexts: ["general"] },
      { id: "رقم الهوية", label: "رقم الهوية", type: "text", section: "details", contexts: ["general", "employee", "participation", "volunteer"], sensitive: true },
      { id: "تفاصيل الإفادة", label: "تفاصيل الإفادة", type: "long", section: "details", contexts: ["general"] },
      { id: "الغرض من الإفادة", label: "الغرض من الإفادة", type: "text", section: "details", contexts: ["general", "participation", "volunteer"] },
      // team / employee
      { id: "اسم الفريق", label: "اسم الفريق", type: "text", section: "details", contexts: ["team"], req: true },
      { id: "اسم الموظف", label: "اسم الموظف", type: "text", section: "details", contexts: ["employee"], req: true },
      { id: "المسمى الوظيفي", label: "المسمى الوظيفي", type: "text", section: "details", contexts: ["employee"], req: true },
      { id: "طبيعة المهمة", label: "طبيعة المهمة", type: "text", section: "details", contexts: ["team", "employee"], req: true },
      { id: "موقع تنفيذ المهمة", label: "موقع تنفيذ المهمة", type: "text", section: "details", contexts: ["team", "employee"], req: true },
      { id: "تاريخ بداية المهمة", label: "تاريخ بداية المهمة", type: "hdate", section: "details", contexts: ["team", "employee"], req: true },
      { id: "تاريخ نهاية المهمة", label: "تاريخ نهاية المهمة", type: "hdate", section: "details", contexts: ["team", "employee"], req: true, after: "تاريخ بداية المهمة" },
      { id: "أعضاء الفريق", label: "أعضاء الفريق", type: "repeat", section: "details", contexts: ["team"], addLabel: "إضافة عضو", cols: [{ k: "name", label: "الاسم" }, { k: "role", label: "الدور", opt: true }] },
      { id: "التسهيلات المطلوبة", label: "التسهيلات المطلوبة", type: "long", section: "details", contexts: ["team", "employee"] },
      // participation / volunteering
      { id: "اسم المشارك", label: "اسم المشارك", type: "text", section: "details", contexts: ["participation"], req: true },
      { id: "البرنامج أو الفعالية", label: "البرنامج أو الفعالية", type: "text", section: "details", contexts: ["participation"], req: true },
      { id: "طبيعة المشاركة", label: "طبيعة المشاركة", type: "text", section: "details", contexts: ["participation"], help: "مثال: متدرباً، متحدثاً، عضو فريق" },
      { id: "تاريخ المشاركة", label: "تاريخ المشاركة", type: "hdate", section: "details", contexts: ["participation"], req: true },
      { id: "اسم المتطوع", label: "اسم المتطوع", type: "text", section: "details", contexts: ["volunteer"], req: true },
      { id: "الفرصة التطوعية", label: "الفرصة التطوعية", type: "text", section: "details", contexts: ["volunteer"], req: true },
      { id: "عدد الساعات التطوعية", label: "عدد الساعات التطوعية", type: "number", section: "details", contexts: ["volunteer"], req: true },
      { id: "تاريخ بداية التطوع", label: "تاريخ بداية التطوع", type: "hdate", section: "details", contexts: ["volunteer"], req: true },
      { id: "تاريخ نهاية التطوع", label: "تاريخ نهاية التطوع", type: "hdate", section: "details", contexts: ["volunteer"], after: "تاريخ بداية التطوع" },
      // custom
      { id: "عنوان الخطاب", label: "عنوان الخطاب", type: "text", section: "details", contexts: ["custom"], help: "بدونه يبدأ الخطاب بـ«إلى من يهمه الأمر»" },
      { id: "المقدمة", label: "المقدمة", type: "long", section: "details", contexts: ["custom"] },
      { id: "موضوع الخطاب", label: "موضوع الخطاب", type: "text", section: "details", contexts: ["custom"] },
      { id: "محتوى الخطاب", label: "محتوى الخطاب", type: "long", section: "details", contexts: ["custom"], req: true },
      { id: "بيانات إضافية", label: "خانات مخصصة (جدول)", type: "table", section: "details", contexts: ["custom"], addLabel: "إضافة خانة", kv: true, cols: [{ k: "k", label: "البيان" }, { k: "v", label: "التفاصيل" }] },
      { id: CLOSING, label: CLOSING, type: "closing", section: "closing" },
    ],
  };
  let SCH = null; // the schema of the template in use (null for ordinary templates)
  const schOf = t => (t && t.schema && Array.isArray(t.schema.fields) && Array.isArray(t.schema.contexts) && t.schema.contexts.length ? t.schema : null);
  const SF = f => (SCH ? SCH.fields.find(x => x.id === f) : null);
  const arr = v => { if (Array.isArray(v)) return v; if (typeof v === "string" && v.trim().startsWith("[")) { try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch { return []; } } return []; };
  const rowFilled = r => r && Object.entries(r).some(([k, x]) => k !== "on" && String(x ?? "").trim());
  // the association's achievements: one official wording for every template (js/achievements.js)
  const isAch = f => !!f && f.type === "repeat" && (f.ach || f.source === "awards" || f.id === "إنجازات الجمعية");
  const achFmt = (id, v) => ({ ...(window.Achievements ? Achievements.DEFAULTS : {}), ...((v && v[id + "#fmt"]) || values[id + "#fmt"] || {}) });
  function present(name, v){
    const s = SF(name), x = v[name];
    if (s && s.type === "toggle") return x === true || x === "1" || x === "true";
    if (s && (s.type === "repeat" || s.type === "table")) return arr(x).some(r => rowFilled(r) && r.on !== false);
    return String(x ?? "").trim() !== "";
  }
  // "A&B|!C": either (A and B) or (not C)
  const testCond = (expr, v) => String(expr || "").split("|").some(any => any.split("&").every(t => { t = t.trim(); const neg = t.startsWith("!"); const n = neg ? t.slice(1).trim() : t; const ok = present(n, v); return neg ? !ok : ok; }));
  const ctxOf = t => { const s = schOf(t); if (!s) return null; const id = values[s.ctxField || DYN_CTX_FIELD]; return s.contexts.find(c => c.id === id) || s.contexts[0]; };
  const inCtx = (f, id) => !f.contexts || !f.contexts.length || f.contexts.includes(id);
  const defOf = f => f.def != null ? f.def : f.type === "toggle" ? false : f.type === "repeat" || f.type === "table" ? [] : f.id === CLOSING ? CLOSINGS[0] : "";
  const itemText = (f, r) => { const c = f.cols || []; const parts = c.map(x => String(r[x.k] ?? "").trim()); if (!parts[0]) return ""; const rest = parts.slice(1).filter((p, i) => p && !(c[i + 1] && c[i + 1].k === "year")); const yr = c.findIndex(x => x.k === "year"); return parts[0] + (rest.length ? " – " + rest.join(" – ") : "") + (yr > 0 && parts[yr] ? ` (${parts[yr]})` : ""); };
  function repeatHtml(raw, v){
    const f = SF(raw);
    if (isAch(f) && window.Achievements){
      const fm = achFmt(raw, v); if (layout && layout.vars && fm.kashida){ const cap = +layout.vars.kash; if (cap <= 0) fm.kashida = false; else fm.degree = Math.min(+fm.degree || 2, cap); }
      const h = Achievements.html(arr(v[raw]).filter(rowFilled), fm);
      return h ? `<span class="lt-v lt-list lt-long lt-achbox" data-f="${esc(raw)}">${h}</span>` : `<span class="lt-blank" data-f="${esc(raw)}">${esc(raw)}</span>`;
    }
    const items = arr(v[raw]).map(r => itemText(f, r)).filter(Boolean);
    return items.length ? `<span class="lt-v lt-list lt-long" data-f="${esc(raw)}">${items.map(x => "• " + esc(x)).join("<br>")}</span>` : `<span class="lt-blank" data-f="${esc(raw)}">${esc(raw)}</span>`;
  }
  function tableHtml(raw, v){
    const f = SF(raw), rows = arr(v[raw]).filter(rowFilled), cols = f.cols || [];
    if (!rows.length) return `<div class="lt-tbl lt-tbl-empty" contenteditable="false" data-f="${esc(raw)}"></div>`;
    let body = "";
    if (f.kv) rows.forEach(r => { if (String(r.k ?? "").trim()) body += `<tr><th>${esc(r.k)}</th><td>${esc(r.v ?? "")}</td></tr>`; });
    else rows.forEach((r, i) => {
      if (rows.length > 1) body += `<tr class="lt-tbl-g"><th colspan="2">${esc(f.itemLabel || f.label)} (${i + 1})</th></tr>`;
      cols.forEach(c => { const x = String(r[c.k] ?? "").trim(); if (!x && c.opt) return; body += `<tr><th>${esc(c.label)}</th><td>${x ? esc(x) : "—"}</td></tr>`; });
    });
    return `<div class="lt-tbl" contenteditable="false" data-f="${esc(raw)}"><table class="lt-table"><thead><tr><th>البيان</th><th>التفاصيل</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  const dateOut = (type, s) => { const d = new Date(s + "T12:00:00"); if (isNaN(d)) return s; return type === "gdate" ? `${weekday(d)} ${greg(d)}م الموافق ${hijri(d)}هـ` : `${weekday(d)} ${hijri(d)}هـ الموافق ${greg(d)}م`; };
  // after the fields are filled: [[if]] parts become marked pieces, a table sits on its own, and a paragraph made only
  // of an optional field (or a condition) follows it
  function condPass(html){
    html = html.replace(/\[\[if ([^\]]+)\]\]([\s\S]*?)\[\[\/if\]\]/g, (_, c, inner) => `<span class="lt-cond" data-cond="${esc(c.replace(/&amp;/g, "&").trim())}">${inner}</span>`);
    if (!SCH) return html;
    const tpl = document.createElement("template"); tpl.innerHTML = html;
    tpl.content.querySelectorAll("p").forEach(p => {
      const kids = [...p.childNodes].filter(n => n.nodeType === 1 || n.textContent.trim());
      if (kids.length !== 1 || kids[0].nodeType !== 1) return;
      const k = kids[0];
      if (k.classList.contains("lt-cond")){ p.dataset.cond = k.dataset.cond; k.replaceWith(...k.childNodes); return; }
      const f = k.dataset && k.dataset.f && SF(k.dataset.f);
      if (f && (!f.req || f.cond)) p.dataset.cond = [f.cond, f.id].filter(Boolean).join("&");
    });
    tpl.content.querySelectorAll(".lt-block").forEach(b => { const f = SF(b.dataset.block); if (f) b.dataset.cond = [f.cond, f.id].filter(Boolean).join("&"); });
    return tpl.innerHTML;
  }
  // show or hide the conditional parts for the current values; a paragraph left with no visible text hides too
  function refreshConds(paper, v){
    if (!paper) return;
    paper.querySelectorAll(".lt-body [data-cond]").forEach(el => { el.hidden = !testCond(el.dataset.cond, v); });
    paper.querySelectorAll(".lt-body p").forEach(p => {
      if (p.dataset.cond || !p.querySelector(".lt-cond")) return;
      const c = p.cloneNode(true); c.querySelectorAll("[hidden]").forEach(x => x.remove());
      p.hidden = !c.textContent.trim();
    });
  }
  // the association picked: its saved details fill the fields that name a source (unless already typed here)
  const AUTOVAL = {};
  function fillFromAssoc(name){
    if (!SCH || !window.Assocs) return false;
    const a = Assocs.byName ? Assocs.byName(name) : (Assocs.list() || []).find(x => x.name === name); if (!a) return false;
    let changed = false;
    SCH.fields.filter(f => f.source).forEach(f => {
      if (f.type === "repeat" || f.type === "table"){
        const src = Array.isArray(a[f.source]) ? a[f.source].filter(rowFilled) : [];
        if (src.length && !arr(values[f.id]).some(rowFilled)){ values[f.id] = src.map(r => ({ ...r })); changed = true; const tg = SCH.fields.find(x => x.type === "toggle" && x.id === f.cond); if (tg && values[tg.id] == null) values[tg.id] = true; }
        return;
      }
      const v = String(a[f.source] ?? "").trim(); if (!v) return;
      const cur = String(values[f.id] ?? "").trim();
      if (!cur || cur === AUTOVAL[f.id]){ values[f.id] = v; AUTOVAL[f.id] = v; changed = true; }
    });
    return changed;
  }
  // before saving: required fields of the chosen context that are shown and empty, and dates in the wrong order
  function dynProblems(){
    const t = curTpl(); SCH = schOf(t); if (!SCH) return { missing: [], order: [] };
    const ctx = ctxOf(t), v = vals(draft()), shown = SCH.fields.filter(f => inCtx(f, ctx.id) && (!f.cond || testCond(f.cond, v)));
    const missing = shown.filter(f => f.req && !present(f.id, v)).map(f => f.label);
    const order = shown.filter(f => f.after && values[f.id] && values[f.after] && values[f.id] < values[f.after]).map(f => f.label);
    return { missing, order };
  }
  async function dynOk(){
    const p = dynProblems();
    if (p.order.length){ UI.alert(`تحقق من التواريخ: ${p.order.join("، ")} قبل تاريخ البداية`); return false; }
    if (p.missing.length) return UI.confirm(`خانات أساسية فارغة: ${p.missing.join("، ")}. ستظهر فارغة في الخطاب. متابعة؟`, { ok: "متابعة" });
    return true;
  }

  const TOWHOM_LINE = "إلى من يهمه الأمر";
  function stripTowhom(body, html){
    if (!html) return String(body || "").replace(/^\s*إلى من يهمه الأمر[ \t]*(\n\s*)+/, "");
    const tpl = document.createElement("template"); tpl.innerHTML = String(body || "");
    const first = [...tpl.content.childNodes].find(n => n.nodeType === 1 || n.textContent.trim());
    if (first && first.nodeType === 1 && first.textContent.trim() === TOWHOM_LINE) first.remove();
    return tpl.innerHTML;
  }
  const withSchema = x => x.title === "إلى من يهمه الأمر" && !x.schema ? { ...x, schema: JSON.parse(JSON.stringify(DYN_TOWHOM)) } : x;

  /* ---------- fields ---------- */
  const unmark = raw => raw.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const splitField = r => { const raw = unmark(r); const i = raw.indexOf("|"); return i < 0 ? { name: raw.trim(), def: null } : { name: raw.slice(0, i).trim(), def: raw.slice(i + 1).trim() }; };
  function fieldsOf(body){ const out = []; for (const m of (body || "").matchAll(FIELD_RX)){ const f = splitField(m[1]).name; if (!AUTO.has(f) && !out.includes(f)) out.push(f); } return out; }
  function defaultsOf(body){ const d = {}; for (const m of (body || "").matchAll(FIELD_RX)){ const { name, def } = splitField(m[1]); if (def != null && !(name in d)) d[name] = def; } return d; }
  const kind0 = f => f === RECIP ? "recip" : f === CLOSING ? "closing" : /إنجازات|قائمة|بنود|نقاط/.test(f) ? "list" : /تاريخ/.test(f) ? "date" : /راتب|بدل|مبلغ|البدلات|تكلفة|عدد|إجمالي/.test(f) ? "number" : /وصف|سبب|موضوع|هدف|رسالة/.test(f) ? "long" : "text";
  const KIND_OF = { text: "text", long: "long", number: "number", hdate: "date", gdate: "date", select: "select", toggle: "toggle", repeat: "repeat", table: "table", assoc: "assoc", closing: "closing" };
  const kind = f => { const s = SF(f); return s ? (s.id === CLOSING ? "closing" : KIND_OF[s.type] || "text") : kind0(f); };
  function fieldValue(f, vals){
    const v = (vals[f] ?? "").toString().trim();
    if (!v) return null;
    const sd = SF(f); if (sd && (sd.type === "hdate" || sd.type === "gdate")) return dateOut(sd.type, v);
    if (kind(f) === "date"){ if (/يوم/.test(f)){ const d = new Date(v + "T12:00:00"); return isNaN(d) ? v : `${weekday(d)} ${hijri(d)}هـ`; } return fmtDateField(v); }
    if (kind(f) === "number" && !isNaN(+v)) return (+v).toLocaleString("en-US");
    return v;
  }
  function recipHtml(vals){
    const name = (vals[RECIP] || "").trim(); const pre = vals[RECIP + "#p"] ?? "السادة";
    const chosen = vals[RECIP + "#s"];
    if (!name) return `<span class="lt-blank" data-f="${esc(RECIP)}">${esc(RECIP)}</span>`;
    const suffix = chosen != null ? chosen : (PREFIXES.find(p => p[0] === pre) || ["", ""])[1];
    return `<span class="lt-to" data-f="${esc(RECIP)}"><span>${pre ? esc(pre) + "/ " : ""}<span class="lt-v">${esc(name)}</span></span>${suffix ? `<span>${esc(suffix)}</span>` : ""}</span>`;
  }

  /* ---------- letter parts ---------- */
  // plain text values are edited right on the page and their box follows (see syncFromPaper);
  // formatted ones (dates, numbers, lists, recipient, closing) are one locked piece changed from their box
  const typable = f => AUTO.has(f) || kind(f) === "text" || kind(f) === "long";
  const atom = h => h.replace(/^<span /, '<span contenteditable="false" ');
  function fieldHtml(raw, vals){ const h = fieldHtml0(raw, vals); return typable(splitField(raw).name) ? h : atom(h); }
  function fieldHtml0(raw, vals){
    raw = splitField(raw).name;
    if (raw === RECIP) return recipHtml(vals);
    const sk = kind(raw);
    if (sk === "repeat") return repeatHtml(raw, vals);
    if (sk === "table") return tableHtml(raw, vals);
    if (sk === "toggle" || sk === "assoc") return `<span class="lt-hid" data-f="${esc(raw)}"></span>`;
    if (kind(raw) === "list"){ // one line per item, shown as bullets
      const lines = (vals[raw] || "").split("\n").map(l => l.trim()).filter(Boolean);
      return lines.length ? `<span class="lt-v lt-list lt-long" data-f="${esc(raw)}">${lines.map(l => "• " + esc(l.replace(/^[•\-*]\s*/, ""))).join("<br>")}</span>` : `<span class="lt-blank" data-f="${esc(raw)}">${esc(raw)}</span>`;
    }
    if (raw === CLOSING){ const v = vals[CLOSING] ?? CLOSINGS[0]; return `<span class="lt-v" data-f="${esc(CLOSING)}">${esc(v)}</span>`; }
    const v = AUTO.has(raw) ? (vals[raw] || "").trim() || null : fieldValue(raw, vals);
    // long values (descriptions, missions) read as normal text; short ones (names, numbers, dates) stand out
    return v ? `<span class="lt-v${kind(raw) === "long" ? " lt-long" : ""}" data-f="${esc(raw)}">${esc(v)}</span>` : `<span class="lt-blank" data-f="${esc(raw)}">${esc(raw)}</span>`;
  }
  // after hand edits, the values that came from fields still follow their fields
  function refreshFields(paper, vals){
    const s = getSelection(), at = s.rangeCount ? s.anchorNode : null;
    paper.querySelectorAll("[data-f]").forEach(el => {
      if (at && el.contains(at)) return;
      // formatting given to the value on the page (bold, size, colour…) stays when the value changes
      const st = el.getAttribute("style");
      let html = fieldHtml(el.dataset.f, vals);
      if (st) html = html.replace(/^<span /, `<span style="${st.replace(/"/g, "&quot;")}" `);
      if (el.outerHTML !== html){ const t = document.createElement("template"); t.innerHTML = html; el.replaceWith(t.content); }
    });
    paper.querySelectorAll(`[data-f="${CLOSING}"]`).forEach(el => { const p = el.closest("p"); if (p && p.textContent.trim() === el.textContent.trim()) p.classList.add("lt-close"); });
    island(paper);
  }
  // on the editable page each typable value is its own small editing area inside the letter:
  // the browser can't delete or split it while typing, so the link to its box never breaks
  function island(paper){
    if (paper.id !== "hrPaper" || !P.editText) return;
    paper.querySelectorAll(".lt-body [data-f]").forEach(el => {
      if (!typable(el.dataset.f) || el.querySelector(":scope > .lt-in")) return;
      const inn = document.createElement("span"); inn.className = "lt-in"; inn.contentEditable = "true"; inn.spellcheck = false;
      inn.append(...el.childNodes); el.append(inn); el.contentEditable = "false";
    });
  }
  function unisland(root){
    root.querySelectorAll(".lt-in").forEach(inn => { const el = inn.parentElement; inn.replaceWith(...inn.childNodes); if (el && el.dataset.f && typable(el.dataset.f)) el.removeAttribute("contenteditable"); });
    return root;
  }
  // recipient, greeting and closing paragraphs get their own look (bold; the closing centred)
  function clsOf(text){
    const t = text.trim();
    if (new RegExp(`^\\{\\{\\s*${RECIP}\\s*(\\|[^}]*)?\\}\\}$`).test(t)) return "lt-recip";
    if (new RegExp(`^\\{\\{\\s*${CLOSING}\\s*(\\|[^}]*)?\\}\\}$`, "s").test(t)) return "lt-close";
    if (/^السلام عليكم ورحمة الله وبركاته/.test(t)) return "lt-hello";
    return "";
  }
  function genBody(body, vals, isHtml){
    const tblTok = s => { const m = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/.exec(s || ""); const n = m && splitField(m[1]).name; return n && kind(n) === "table" ? n : null; };
    if (isHtml){
      const tpl = document.createElement("template"); tpl.innerHTML = clean(body);
      tpl.content.querySelectorAll("p,div,h3,h4").forEach(p => {
        const c = clsOf(p.textContent); if (c) p.classList.add(c);
        const tk = tblTok(p.textContent); if (tk && p.parentNode){ const d = document.createElement("div"); d.className = "lt-block"; d.dataset.block = tk; d.textContent = p.textContent.trim(); p.replaceWith(d); }
      });
      return condPass(tpl.innerHTML.replace(FIELD_RX, (_, f) => fieldHtml(f, vals)));
    }
    const fill = text => esc(text).replace(FIELD_RX, (_, f) => fieldHtml(f, vals));
    return condPass((body || "").split(/\n\s*\n/).map(p => { const tk = tblTok(p); if (tk) return `<div class="lt-block" data-block="${esc(tk)}">${fieldHtml(tk, vals)}</div>`; const c = clsOf(p); return `<p${c ? ` class="${c}"` : ""}>${fill(p).replace(/\n/g, "<br>")}</p>`; }).join(""));
  }
  const plainToHtml = text => (text || "").split(/\n\s*\n/).map(p => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("") || "<p><br></p>";
  const sealOn = p => ({ sig: !!(p.showSig !== false && seal.sig), stamp: !!(p.showStamp !== false && seal.stamp) });
  const genSign = (L, p = {}) => { const o = sealOn(p);
    return `<div class="lt-role">${esc(L.signRole || "")}</div><div class="lt-name">${esc(L.signName || "")}</div>` +
      (o.sig || o.stamp ? `<div class="lt-sigspace"></div>` : `<div class="lt-line">التوقيع: ...................................</div><div class="lt-stamp">الختم</div>`); };
  // signature and stamp on a layer over the whole page; on the editable page they can be dragged
  function sealHtml(p, editable, sk = 1){
    const o = sealOn(p); if (!o.sig && !o.stamp) return "";
    const pos = p.sealPos, sz0 = p.sealSize || seal, sz = { stampW: +sz0.stampW * sk, sigH: +sz0.sigH * sk };
    const handles = editable ? '<i class="h nw"></i><i class="h ne"></i><i class="h sw"></i><i class="h se"></i>' : "";
    const at = k => pos && pos[k + "X"] != null && !isNaN(pos[k + "X"]) ? `left:${pos[k + "X"]}mm;top:${pos[k + "Y"]}mm;` : null;
    const box = (k, src, alt, size) => { const a = at(k);
      return `<div class="lt-sb ${k}${editable ? " drag" : ""}"${a ? "" : " data-auto"} data-k="${k}" style="${a || "left:0;top:0;visibility:hidden;"}${size}"><img src="${src}" alt="${alt}" draggable="false">${handles}</div>`; };
    return `<div class="lt-seal" contenteditable="false">` +
      (o.stamp ? box("stamp", seal.stamp, "الختم", `width:${sz.stampW}mm`) : "") +
      (o.sig ? box("sig", seal.sig, "التوقيع", `height:${sz.sigH}mm`) : "") + `</div>`;
  }
  // the point under the signer's name, in mm from the page's top-left corner
  function anchorOf(paper){
    const sign = paper.querySelector(".lt-sign"); if (!sign) return null;
    const pr = paper.getBoundingClientRect(); if (!pr.width) return null;
    const k = pr.width / paper.offsetWidth || 1;
    const sp = sign.querySelector(".lt-sigspace"), nm = sign.querySelector(".lt-name");
    const sr = sign.getBoundingClientRect();
    const y = sp ? sp.getBoundingClientRect().top : nm && nm.textContent.trim() ? nm.getBoundingClientRect().bottom : sr.bottom;
    return { x: ((sr.left + sr.right) / 2 - pr.left) / k / PX_MM, y: (y - pr.top) / k / PX_MM, k };
  }
  const baseOf = (key, w, h, A) => key === "sig" ? { x: A.x - w / 2, y: A.y + 1 } : { x: A.x - w * 1.05, y: A.y - h * 0.2 };
  // new-layout letters: inside the reserved room under the name, the signature a little to the right and the stamp beside it
  // on the left (they may touch, never the name or the role)
  const baseOf2 = (key, w, h, A) => key === "sig" ? { x: A.x - w * .35, y: A.y + .5 } : { x: A.x - w * 1.12, y: A.y + .5 };
  function boxSize(b, A){ const r = b.getBoundingClientRect(); return { w: r.width / A.k / PX_MM, h: r.height / A.k / PX_MM }; }
  function placeSeal(paper){
    if (!paper) return;
    const A = anchorOf(paper); if (!A) return;
    paper.querySelectorAll(".lt-sb:not([data-auto])").forEach(b => { const im = b.querySelector("img"); if (im && im.complete) clampSeal(paper, b, A); else if (im) im.addEventListener("load", () => clampSeal(paper, b, A), { once: true }); });
    paper.querySelectorAll(".lt-sb[data-auto]").forEach(b => {
      const key = b.dataset.k, img = b.querySelector("img");
      const place = () => {
        const { w, h } = boxSize(b, A), base = (paper.querySelector(".lt-content.lt-v2") ? baseOf2 : baseOf)(key, w, h, A);
        b.style.left = (base.x + (+seal[key + "DX"] || 0)) + "mm"; b.style.top = (base.y + (+seal[key + "DY"] || 0)) + "mm";
        b.style.visibility = "";
      };
      if (img.complete && img.naturalWidth) place(); else img.addEventListener("load", place, { once: true });
    });
  }
  // new-layout letters: a signature or stamp box that would run into the footer's safety zone moves up
  function clampSeal(paper, b, A){
    const c = paper.querySelector(".lt-content.lt-v2"); if (!c || c.classList.contains("lt-multi")) return;
    const limit = 297 - (parseFloat(c.dataset.pb) || 0), { h } = boxSize(b, A), top = parseFloat(b.style.top) || 0;
    if (top + h > limit) b.style.top = Math.max(0, limit - h) + "mm";
  }
  function metaHtml(L){
    const d = parseDay(L.date);
    return `<div class="lt-m"><span>اليوم:</span> ${weekday(d)}</div><div class="lt-m"><span>التاريخ:</span> ${hijri(d)} هـ</div><div class="lt-m"><span>الموافق:</span> ${greg(d)} م</div><div class="lt-m"><span>الرقم:</span> <bdi>${esc(L.ref ? String(L.ref).split("/")[0] : "يُعطى عند الحفظ")}</bdi></div>`;
  }
  // inside the date frame: the recipient, the outgoing number, then the day and the Gregorian date
  // measure text with a canvas so the size is the same on screen, in print and when reprinting
  const measureCtx = document.createElement("canvas").getContext("2d");
  function fitSize(text, base, widthMm){
    const fam = getComputedStyle(document.body).fontFamily;
    measureCtx.font = `600 ${base}px ${fam}`;
    const w = measureCtx.measureText(text).width, avail = widthMm * 96 / 25.4 * 0.96;
    return w > avail ? Math.max(6, Math.floor(base * avail / w * 10) / 10) : base;
  }
  // three centred lines: the recipient (bold), the number, then the day and date; each stays on one line,
  // and the number and date lines always share one size so the block looks even
  function frameHtml(L, fr){
    const d = parseDay(L.date), f = L.fields || {};
    const name = (f[RECIP] || "").trim();
    // the frame shows the letter's number only (011), the year stays in the full reference (011/1448)
    const ref = L.ref ? String(L.ref).split("/")[0] : "يُعطى عند الحفظ";
    const line2 = ref, line3 = `${weekday(d)} ${greg(d)} م`;
    const base = fr ? fr.fontSize : 12, room = fr ? fr.w - 2 * fr.padSide : 60;
    const nameSize = name ? fitSize(name, base + 1, room) : base;
    const small = Math.min(fitSize(line2, base, room), fitSize(line3, base, room));
    const to = name ? esc(name) : `<span class="lt-blank">${esc(RECIP)}</span>`;
    return `<div class="lt-m lt-fto" style="font-size:${nameSize}px">${to}</div>` +
      `<div class="lt-m lt-fl" style="font-size:${small}px"><bdi>${esc(ref)}</bdi></div>` +
      `<div class="lt-m lt-fl" style="font-size:${small}px">${esc(line3)}</div>`;
  }
  /* the whole A4 page; parts = { title, body, sign, hdr, ftr } (HTML), editable puts contenteditable on them */
  /* ---------- page layout of new letters (A4, one page by default) ----------
     A letter saved with `layout` uses this layout everywhere it is drawn (editor, preview, print, PDF): sizes in pt/mm as
     CSS variables on .lt-content.lt-v2, the approval block on the physical left, a reserved space for the signature and
     stamp, and a safety gap above the letterhead footer. Letters saved before (no layout) keep their look unless the
     person applies the new layout to them.
     layout = { preset: comfortable|balanced|compact, auto, allow2, vars: { fs, lh, pg, tg, cg, sg, tp, sk, kash } }
       fs body size (pt) · lh line height · pg paragraph gap (pt) · tg title gap (mm) · cg closing gap (pt)
       sg gap before the approval block (mm) · tp table cell padding (px) · sk signature/stamp scale · kash kashida cap
     Smart fit: from the chosen preset, the gentlest changes come first (empty paragraphs, gaps, line height, the
     approval block, the signature/stamp size, the kashida) and the body size last, never under 12pt. Nothing is cut,
     hidden or deleted; when even that is not enough the editor says so and offers a second page as an exception. */
  const LAY_PRESETS = {
    comfortable: { fs: 15, lh: 1.6, pg: 6, tg: 7, cg: 5, sg: 6, tp: 4, sk: 1, kash: 3 },
    balanced: { fs: 14, lh: 1.5, pg: 5, tg: 6, cg: 4, sg: 4, tp: 3.5, sk: 1, kash: 3 },
    compact: { fs: 13, lh: 1.35, pg: 3, tg: 4, cg: 3, sg: 3, tp: 2.5, sk: .9, kash: 2 },
  };
  const LAY_MIN = { fs: 12, lh: 1.25, pg: 2, sk: .8 };
  const newLayout = (preset = "balanced") => ({ preset, auto: true, allow2: false, vars: { ...LAY_PRESETS[preset] } });
  let layout = newLayout();
  const lower = (v, k, x) => { if (v[k] > x){ v[k] = x; return true; } return false; };
  const FIT_STEPS = [
    v => lower(v, "pg", 4), v => lower(v, "pg", 3), v => lower(v, "tg", 4), v => lower(v, "tg", 3), v => lower(v, "cg", 3), v => lower(v, "cg", 2),
    v => lower(v, "tp", 2.5), v => lower(v, "tp", 2), v => lower(v, "lh", 1.45), v => lower(v, "lh", 1.4), v => lower(v, "lh", 1.35), v => lower(v, "lh", 1.3), v => lower(v, "lh", 1.25),
    v => lower(v, "sg", 3), v => lower(v, "sg", 2), v => lower(v, "sk", .9), v => lower(v, "sk", .82), v => lower(v, "sk", .78),
    Object.assign(v => lower(v, "kash", 1), { kash: true }), Object.assign(v => lower(v, "kash", 0), { kash: true }),
    v => lower(v, "fs", 13.5), v => lower(v, "fs", 13), v => lower(v, "fs", 12.5), v => lower(v, "fs", 12),
  ];
  const layVars = v => `--lt-fs:${v.fs};--lt-lh:${v.lh};--lt-pg:${v.pg};--lt-tg:${v.tg};--lt-cg:${v.cg};--lt-sg:${v.sg};--lt-tp:${v.tp};`;
  // the room below the name: the signature and the stamp side by side, the taller of the two (a round stamp is as tall as wide)
  const sigSpace = (sz, sk) => Math.round((Math.max((+sz.sigH || 18), (+sz.stampW || 32) * .96) * (sk || 1) + 2) * 10) / 10;
  function applyLayout(paper){
    const c = paper && paper.querySelector(".lt-content.lt-v2"); if (!c || !layout) return null;
    const v = layout.vars;
    c.style.cssText = c.style.cssText.replace(/--lt-[a-z]+:[^;]*;?/g, "") + layVars(v);
    c.style.setProperty("--lt-sigspace", sigSpace(seal, v.sk));
    paper.querySelectorAll(".lt-sb.stamp").forEach(b => { b.style.width = (+seal.stampW * v.sk) + "mm"; });
    paper.querySelectorAll(".lt-sb.sig").forEach(b => { b.style.height = (+seal.sigH * v.sk) + "mm"; });
    c.classList.toggle("lt-multi", !!layout.allow2);
    return c;
  }
  // how far the content runs past the start of the footer safety zone (the bottom padding), in px: the approval block
  // is the last thing on the page, so its bottom edge is where the content ends
  const overflow = c => { const sb = c.querySelector(".lt-signbox"), pb = parseFloat(getComputedStyle(c).paddingBottom) || 0; if (!sb) return c.scrollHeight - c.clientHeight; return Math.max(c.scrollHeight - c.clientHeight, sb.offsetTop + sb.offsetHeight - (c.clientHeight - pb)); };
  // a paragraph with nothing in it takes no room (only while the letter needs the space)
  const markEmpty = (c, on) => c.querySelectorAll(".lt-body > p").forEach(p => { const empty = !p.textContent.trim() && !p.querySelector("img,table,.lt-tbl"); p.classList.toggle("lt-emptyp", on && empty); });
  function measure(c){
    const over = overflow(c), mm = c.offsetHeight / 297, sb = c.querySelector(".lt-signbox"), body = c.querySelector(".lt-body");
    const free = sb && body ? sb.offsetTop - (body.offsetTop + body.offsetHeight) : 0;
    const h = c.clientHeight, pages = over > 1 && h > 0 ? Math.min(99, Math.ceil((h + over) / h)) : 1;
    return { over, pages, freeMm: free / mm, state: over > 1 ? "over" : free / mm < 10 ? "near" : "ok" };
  }
  const imgsReady = el => Promise.all([...el.querySelectorAll("img")].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
  let fitT = 0, fitting = false, lastFit = null, fitPending = false;
  const scheduleFit = (ms = 200) => { clearTimeout(fitT); fitT = setTimeout(() => runFit(false), ms); };
  async function runFit(force){
    const paper = $("hrPaper"), c = paper && paper.querySelector(".lt-content.lt-v2");
    if (!c || !layout){ fitUI(null); return null; }
    if (!c.clientHeight){ fitPending = true; return lastFit; }
    if (fitting) return lastFit; fitting = true;
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await imgsReady(paper);
      if (layout.auto || force){
        const before = layout.vars.kash;
        layout.vars = { ...LAY_PRESETS[layout.preset] || LAY_PRESETS.balanced };
        applyLayout(paper); markEmpty(c, false);
        if (before !== layout.vars.kash) refreshFields(paper, vals(draft()));
        if (overflow(c) > 1) markEmpty(c, true);
        for (const step of FIT_STEPS){
          if (layout.allow2 || overflow(c) <= 1) break;
          if (step(layout.vars)){ applyLayout(paper); if (step.kash) refreshFields(paper, vals(draft())); }
        }
      } else { applyLayout(paper); markEmpty(c, overflow(c) > 1); }
      placeSeal(paper);
      lastFit = measure(c); fitUI(lastFit);
      return lastFit;
    } finally { fitting = false; }
  }
  // the indicator above the page (never part of the letter)
  function fitUI(m){
    const bar = $("hrFit"); if (!bar) return;
    const legacy = !layout && !!$("hrPaper").querySelector(".lt-content");
    bar.hidden = !$("hrPaper").querySelector(".lt-content");
    const st = $("hrFitSt"), txt = $("hrFitT");
    $("hrLayCtl").hidden = legacy; $("hrLayApply").hidden = !legacy;
    if (legacy){ st.dataset.s = "legacy"; txt.textContent = "خطاب بتنسيق سابق: يبقى كما حُفظ"; return; }
    if (!m) return;
    $("hrLay").value = layout.preset;
    st.dataset.s = layout.allow2 && m.state === "over" ? "near" : m.state;
    txt.textContent = m.state === "over" ? (layout.allow2 ? `${m.pages} صفحات — صفحة ثانية مسموحة استثنائياً` : `المحتوى يتجاوز صفحة واحدة (${m.pages} صفحات) — اختصر المحتوى أو راجع إعدادات التنسيق`)
      : m.state === "near" ? "صفحة واحدة — قريب من الحد الأقصى" : "صفحة واحدة — التنسيق مناسب";
    $("hrFitBtn").hidden = !(m.state === "over" && !layout.allow2) && layout.auto;
    $("hrAllow2Wrap").hidden = !(m.state === "over" || layout.allow2); $("hrAllow2").checked = !!layout.allow2;
    const v = layout.vars; [["hrLfs", "fs"], ["hrLlh", "lh"], ["hrLpg", "pg"], ["hrLsg", "sg"]].forEach(([id, k]) => { const el = $(id); if (el && document.activeElement !== el) el.value = v[k]; });
  }
  // before printing, saving or submitting: say it if the letter runs past one page
  async function pageOk(){
    if (!layout) return true;
    const m = await runFit(false);
    if (!m || m.state !== "over" || layout.allow2) return true;
    return UI.confirm(`المحتوى لا يتسع في صفحة واحدة ضمن الحدود المقروءة (${m.pages} صفحات). اختصر المحتوى أو راجع إعدادات التنسيق، أو تابع وستُطبع الصفحة الأولى فقط.`, { ok: "متابعة" });
  }

  function paperInner(L, head, parts, editable, sealEditable = editable){
    const ce = editable ? ' contenteditable="true" spellcheck="false"' : "";
    const m = (head && head.margins) || { top: 22, bottom: 22, side: 20 };
    const fr = head && head.frame && head.frame.image ? head.frame : null;
    const hdr = parts.showHdr !== false && (parts.hdr || editable) ? `<div class="lt-hdr" style="top:6mm;inset-inline:${m.side}mm;min-height:${Math.max(8, m.top - 10)}mm"${ce} data-ph="ترويسة أعلى الصفحة">${parts.hdr || ""}</div>` : "";
    const ftr = parts.showFtr !== false && (parts.ftr || editable) ? `<div class="lt-ftr" style="bottom:6mm;inset-inline:${m.side}mm;min-height:${Math.max(8, m.bottom - 10)}mm"${ce} data-ph="تذييل أسفل الصفحة">${parts.ftr || ""}</div>` : "";
    const frame = fr ? `<div class="lt-frame" style="top:${fr.y}mm;left:${fr.x}mm;width:${fr.w}mm"><img src="${fr.image}" alt=""><div class="lt-frame-t" style="padding:${fr.padTop}mm ${fr.padSide}mm 0;font-size:${fr.fontSize}px">${frameHtml(L, fr)}</div></div>` : "";
    const plainHead = !fr ? `<header class="lt-head">${head && head.bg ? "<span></span>" : `<div class="lt-org">${esc(L.assoc || "")}</div>`}<div class="lt-meta">${metaHtml(L)}</div></header>` : "";
    const lay = L.layout && L.layout.vars ? L.layout : null;
    const mr = m.right ?? m.side, ml = m.left ?? m.side, safe = m.safe ?? 10, pb = (+m.bottom || 0) + (lay ? +safe : 0);
    const cs = lay ? `padding:${m.top}mm ${mr}mm ${pb}mm ${ml}mm;${layVars(lay.vars)}--lt-sigspace:${sigSpace(parts.sealSize || seal, lay.vars.sk)}` : `padding:${m.top}mm ${m.side}mm ${m.bottom}mm`;
    return `${hdr}${frame}<div class="lt-content${lay ? " lt-v2" + (lay.allow2 ? " lt-multi" : "") : ""}" data-pb="${pb}" style="${cs}">${plainHead}
      <h2 class="lt-title"${ce}>${parts.title}</h2><div class="lt-body"${ce}>${parts.body}</div><div class="lt-signbox"><footer class="lt-sign"${ce}>${parts.sign}</footer></div></div>${ftr}${sealHtml(parts, sealEditable, lay ? lay.vars.sk : 1)}`;
  }
  const paperStyle = head => head && head.bg ? `background-image:url("${head.bg}")` : "";

  /* ---------- new letter: form + editable paper ---------- */
  const curTpl = () => templates.find(t => t.id === $("hrTpl").value) || null;
  const curHead = () => heads.find(h => h.id === $("hrHead").value) || null;
  function draft(){
    const t = curTpl() || { title: "", body: "" };
    SCH = schOf(t); const cx = SCH ? ctxOf(t) : null, tb = cx ? cx.body : t.body;
    const defs = defaultsOf(tb);
    const fields = Object.fromEntries(fieldsOf(tb).flatMap(f => f === RECIP ? [[f, values[f] || ""], [f + "#p", values[f + "#p"] ?? "السادة"], ...(values[f + "#s"] != null ? [[f + "#s", values[f + "#s"]]] : [])] : [[f, values[f] ?? defs[f] ?? (f === CLOSING ? CLOSINGS[0] : "")]]));
    if (SCH){ SCH.fields.forEach(f => { if (f.type !== "closing") fields[f.id] = values[f.id] ?? defOf(f); if (isAch(f) && values[f.id + "#fmt"]) fields[f.id + "#fmt"] = values[f.id + "#fmt"]; }); fields[SCH.ctxField || DYN_CTX_FIELD] = cx.id; }
    return { ref: editingLetter && editingLetter.kind !== "request" ? editingLetter.ref : undefined, title: t.title, body: tb, html: cx ? !!cx.html : !!t.html, templateId: t.id || "", headId: $("hrHead").value || "", assoc: $("hrAssoc").value.trim(), date: $("hrDate").value || ymd(new Date()),
             fields, layout: layout ? JSON.parse(JSON.stringify(layout)) : null, signName: $("hrSignName").value.trim(), signRole: $("hrSignRole").value.trim(), showSig: !pendSign() && $("hrShowSig").checked, showStamp: !pendSign() && $("hrShowStamp").checked };
  }
  const vals = L => ({ ...L.fields, [ASSOC_FIELD]: L.assoc, "صفة المعتمد": L.signRole, "اسم المعتمد": L.signName });
  function headParts(head){ return { hdr: head ? head.hdr || "" : "", ftr: head ? head.ftr || "" : "" }; }
  // users who can only submit: no signer, signature or stamp anywhere until the final approval
  const pendSign = () => !P.issue && !P.admin;
  const PENDING_SIGN = '<div class="lt-pend">الاعتماد والتوقيع والختم تظهر بعد الاعتماد النهائي</div>';
  function renderPaper(force){
    const paper = $("hrPaper"), t = curTpl(), head = curHead(), L = draft();
    if (!t){ paper.removeAttribute("style"); paper.innerHTML = '<p class="lt-empty">اختر نوع الخطاب</p>'; fit(); return; }
    if (manual && !force){ // keep the edited text, only refresh the date and number
      paper.querySelectorAll(".lt-meta").forEach(el => { el.innerHTML = metaHtml(L); });
      const fr = head && head.frame && head.frame.image ? head.frame : null;
      paper.querySelectorAll(".lt-frame-t").forEach(el => { el.innerHTML = frameHtml(L, fr); });
      relink(paper, L);
      refreshFields(paper, vals(L));
      refreshConds(paper, vals(L));
      lastVals = vals(L);
      scheduleFit();
      return;
    }
    const keep = force === "head" || force === "sign" ? grab() : null;
    // users who can only submit see no signer, signature or stamp until the final approval
    const pend = pendSign();
    const sw = pend ? { showSig: false, showStamp: false } : { showSig: L.showSig, showStamp: L.showStamp };
    const signHtml = pend ? PENDING_SIGN : genSign(L, sw);
    if (keep && (force === "sign" || pend)) keep.sign = signHtml;
    const parts = keep ? { ...keep, ...headParts(head), showHdr, showFtr, ...sw, sealPos: null, sealSize: null } :
      { title: esc(t.title), body: genBody(L.body, vals(L), !!L.html), sign: signHtml, ...headParts(head), showHdr, showFtr, ...sw };
    paper.setAttribute("style", paperStyle(head));
    paper.innerHTML = paperInner(L, head, parts, P.editText, P.seal);
    island(paper);
    refreshConds(paper, vals(L));
    fit(); placeSeal(paper);
    lastVals = vals(L);
    scheduleFit(60);
  }
  // letters edited before values were locked: a field whose piece is gone is found again by its old text
  let lastVals = null;
  function relink(paper, L){
    const body = paper.querySelector(".lt-body"); if (!body || !lastVals) return;
    const now = vals(L);
    fieldsOf(L.body).forEach(f => {
      if (["list", "repeat", "table", "toggle", "assoc"].includes(kind(f)) || f === RECIP || body.querySelector(`[data-f="${CSS.escape(f)}"]`)) return;
      const old = AUTO.has(f) ? (lastVals[f] || "").trim() : fieldValue(f, lastVals);
      if (!old || old === (AUTO.has(f) ? (now[f] || "").trim() : fieldValue(f, now))) return;
      const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());){
        const i = n.data.indexOf(old); if (i < 0 || n.parentElement.closest("[data-f]")) continue;
        const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + old.length);
        const t = document.createElement("template"); t.innerHTML = fieldHtml(f, lastVals);
        r.deleteContents(); r.insertNode(t.content); break;
      }
    });
  }
  // typing inside a value on the page updates its box, and the same value elsewhere in the letter
  const SRC = { [ASSOC_FIELD]: "hrAssoc", "اسم المعتمد": "hrSignName", "صفة المعتمد": "hrSignRole" };
  function syncFromPaper(){
    const s = getSelection(); if (!s.rangeCount) return;
    const n = s.anchorNode, el = n && (n.nodeType === 1 ? n : n.parentElement);
    const span = el && el.closest("#hrPaper [data-f]"); if (!span || !typable(span.dataset.f)) return;
    const f = span.dataset.f, text = span.textContent;
    span.classList.toggle("lt-blank", !text.trim()); span.classList.toggle("lt-v", !!text.trim());
    if (SRC[f]){ $(SRC[f]).value = text; if (f !== ASSOC_FIELD) sign = { name: $("hrSignName").value, role: $("hrSignRole").value }; }
    else {
      values[f] = text;
      const row = [...$("hrFields").querySelectorAll(".s-row")].find(r => r.dataset.f === f), inp = row && row.querySelector("input,textarea");
      if (inp) inp.value = text;
    }
    const v = vals(draft());
    $("hrPaper").querySelectorAll(`[data-f="${CSS.escape(f)}"]`).forEach(o => {
      if (o === span) return; const t = document.createElement("template"); t.innerHTML = fieldHtml(f, v); o.replaceWith(t.content);
    });
    island($("hrPaper"));
    refreshConds($("hrPaper"), v);
    lastVals = v;
  }
  $("hrPaper").addEventListener("input", syncFromPaper);
  $("hrPaper").addEventListener("input", () => scheduleFit(400));
  $("hrPaper").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.closest && e.target.closest(".lt-in")) e.preventDefault(); });
  $("hrLay").addEventListener("change", e => { if (!layout) return; layout.preset = e.target.value; layout.auto = true; runFit(true); });
  $("hrFitBtn").addEventListener("click", () => { if (!layout) return; layout.auto = true; layout.allow2 = false; runFit(true).then(m => { if (m && m.state === "over") UI.toast("تعذّر الاحتواء في صفحة واحدة ضمن الحدود المقروءة (خط 12pt على الأقل). اختصر المحتوى أو اسمح بصفحة ثانية", "err"); else UI.toast("احتُوي الخطاب في صفحة واحدة"); }); });
  $("hrLayReset").addEventListener("click", () => { if (!layout) return; layout = newLayout("balanced"); runFit(true); UI.toast("استُعيد التنسيق الافتراضي (متوازن)"); });
  $("hrAllow2").addEventListener("change", e => { if (!layout) return; layout.allow2 = e.target.checked; runFit(true); });
  $("hrLayApply").addEventListener("click", async () => { if (!(await UI.confirm("تطبيق التنسيق الجديد على هذا الخطاب؟ يتغير شكل الصفحة (الخطوط والمسافات ومنطقة الاعتماد) عند حفظه.", { ok: "تطبيق" }))) return; layout = newLayout("balanced"); renderPaper("head"); });
  // advanced: the values themselves (the smart fit stops changing them until «احتواء في صفحة واحدة» is pressed)
  [["hrLfs", "fs", 12, 18], ["hrLlh", "lh", 1.2, 2], ["hrLpg", "pg", 0, 12], ["hrLsg", "sg", 0, 15]].forEach(([id, k, lo, hi]) => $(id).addEventListener("change", e => { if (!layout) return; const x = Math.min(hi, Math.max(lo, +e.target.value || lo)); e.target.value = x; layout.vars[k] = x; layout.auto = false; runFit(false); }));
  // clicking a value on the page opens its box in the form
  $("hrPaper").addEventListener("click", e => {
    const el = e.target.closest("[data-f]"); if (!el || !el.closest(".lt-body,.lt-frame-t")) return;
    if (typable(el.dataset.f) && el.querySelector(".lt-in")){ const row = [...$("hrFields").querySelectorAll(".s-row")].find(r => r.dataset.f === el.dataset.f); if (row){ row.classList.remove("hr-flash"); void row.offsetWidth; row.classList.add("hr-flash"); } return; }
    const row = [...$("hrFields").querySelectorAll(".s-row")].find(r => r.dataset.f === el.dataset.f); if (!row) return;
    const inp = row.querySelector("input,textarea,select"); if (!inp) return;
    row.scrollIntoView({ block: "center", behavior: "smooth" }); inp.focus({ preventScroll: true });
    row.classList.remove("hr-flash"); void row.offsetWidth; row.classList.add("hr-flash");
  });
  function grab(){
    const p = $("hrPaper"), g = sel => { const el = p.querySelector(sel); return el ? clean(unisland(el.cloneNode(true)).innerHTML) : ""; };
    return { title: g(".lt-title"), body: g(".lt-body"), sign: g(".lt-sign"), hdr: g(".lt-hdr"), ftr: g(".lt-ftr"), showHdr, showFtr, showSig: !pendSign() && $("hrShowSig").checked, showStamp: !pendSign() && $("hrShowStamp").checked, sealPos: sealNow(), sealSize: sealSizeNow() };
  }
  function sealNow(){
    const p = $("hrPaper"), box = k => p.querySelector(`.lt-sb[data-k="${k}"]`);
    const r = {};
    ["sig", "stamp"].forEach(k => { const b = box(k); if (b){ r[k + "X"] = parseFloat(b.style.left); r[k + "Y"] = parseFloat(b.style.top); } });
    return Object.keys(r).length ? r : null;
  }
  function sealSizeNow(){ return { sigH: seal.sigH, stampW: seal.stampW }; }
  // picking a closing phrase brings the closing line back if it was removed while editing the letter by hand
  function ensureClosing(){
    const body = $("hrPaper").querySelector(".lt-body"); if (!body || body.querySelector(`[data-f="${CLOSING}"]`)) return;
    const p = document.createElement("p"); p.className = "lt-close";
    p.innerHTML = fieldHtml(CLOSING, vals(draft()));
    body.append(p);
  }
  function setManual(on){ manual = on; $("hrManual").hidden = !on; }
  $("hrPaper").addEventListener("input", e => { if (!manual && e.target.closest(".lt-title,.lt-body,.lt-sign,.lt-hdr,.lt-ftr")) setManual(true); });

  // the page is drawn at its real size (210×297mm) and scaled to fit the preview column
  function fit(){
    document.querySelectorAll(".hr-paper-wrap").forEach(w => {
      const p = w.querySelector(".hr-paper"); if (!p) return;
      const k = Math.min(1, (w.clientWidth - 32) / p.offsetWidth);
      p.style.setProperty("--k", k);
      w.style.height = (p.offsetHeight * k + 32) + "px";
    });
  }
  new ResizeObserver(() => { fit(); const c = $("hrPaper").querySelector(".lt-content.lt-v2"); if (fitPending && c && c.clientHeight){ fitPending = false; scheduleFit(60); } }).observe($("hrNew"));
  window.addEventListener("app:view", e => { if (e.detail === "hr/letters") setTimeout(() => { fit(); placeSeal($("hrPaper")); }, 30); });

  function renderFields(){
    const box = $("hrFields"); box.innerHTML = ""; box.classList.remove("hr-dyn");
    const t = curTpl(); if (!t) return;
    if (schOf(t)){ renderDyn(t); return; }
    fieldsOf(t.body).forEach(f => {
      const row = document.createElement("div"); row.className = "s-row"; row.dataset.f = f;
      const id = "hrf-" + Math.random().toString(36).slice(2, 8);
      const k = kind(f);
      if (k === "recip"){
        row.innerHTML = `<label for="${id}"></label><div class="hr-recip"><select class="select" aria-label="الصفة"></select><select class="select" aria-label="اللقب الختامي"></select><input class="input" id="${id}" type="text" placeholder="اسم الجهة"></div>`;
        const [sel, suf] = row.querySelectorAll("select");
        PREFIXES.forEach(([p]) => sel.append(new Option(p || "بدون صفة", p)));
        SUFFIXES.forEach(x => suf.append(new Option(x || "بدون لقب", x)));
        const defSuf = () => (PREFIXES.find(p => p[0] === sel.value) || ["", ""])[1];
        sel.value = values[f + "#p"] ?? "السادة";
        suf.value = values[f + "#s"] ?? defSuf();
        // the closing title follows the prefix until it is picked by hand
        sel.addEventListener("change", () => { values[f + "#p"] = sel.value; if (values[f + "#s"] == null) suf.value = defSuf(); renderPaper(); });
        suf.addEventListener("change", () => { values[f + "#s"] = suf.value; renderPaper(); });
      } else if (k === "closing"){
        row.innerHTML = `<label for="${id}"></label><select class="select" id="${id}"></select>`;
        const sel = row.querySelector("select");
        const own = defaultsOf(t.body)[f];
        [...(own != null && !CLOSINGS.includes(own) ? [own] : []), ...CLOSINGS].forEach(x => sel.append(new Option(x ? x.replace(/،+$/, "") : "بدون", x)));
        sel.value = values[f] ?? own ?? CLOSINGS[0];
        sel.addEventListener("change", () => { values[f] = sel.value; renderPaper(); ensureClosing(); });
        row.querySelector("label").textContent = f; box.append(row); return;
      } else {
        row.innerHTML = `<label for="${id}"></label>` + (k === "list" ? `<textarea class="input" id="${id}" rows="4" placeholder="كل بند في سطر"></textarea>` : k === "long" ? `<textarea class="input" id="${id}" rows="3"></textarea>` : `<input class="input" id="${id}" type="${k === "date" ? "date" : k === "number" ? "number" : "text"}"${k === "number" ? ' inputmode="decimal" min="0" step="any"' : ""}>`);
      }
      row.querySelector("label").textContent = f;
      const inp = row.querySelector("input,textarea"); inp.value = values[f] ?? defaultsOf(t.body)[f] ?? "";
      inp.addEventListener("input", () => { values[f] = inp.value; renderPaper(); });
      box.append(row);
    });
  }
  /* ---------- the form of a dynamic template: sections that open and close, only the chosen context's fields ---------- */
  let dynOpen = null;
  function renderDyn(t){
    const box = $("hrFields"); box.innerHTML = ""; box.classList.add("hr-dyn");
    SCH = schOf(t); const ctx = ctxOf(t), v = vals(draft());
    if (!dynOpen){ try { dynOpen = new Set(JSON.parse(localStorage.getItem("hr-dyn-open") || "null") || ["basic", "details", "trip", "program"]); } catch { dynOpen = new Set(["basic", "details"]); } }
    const sec = (id, label) => { const d = document.createElement("details"); d.className = "hr-dsec"; d.dataset.sec = id; d.open = dynOpen.has(id);
      d.innerHTML = `<summary><span>${esc(label)}</span><i class="hr-dsec-n"></i></summary><div class="hr-dsec-b"></div>`;
      d.addEventListener("toggle", () => { d.open ? dynOpen.add(id) : dynOpen.delete(id); try { localStorage.setItem("hr-dyn-open", JSON.stringify([...dynOpen])); } catch {} });
      box.append(d); return d.querySelector(".hr-dsec-b"); };
    // the context first
    const b0 = sec("basic", (SCH.sections.find(s => s.id === "basic") || { label: "البيانات الأساسية" }).label);
    const r0 = document.createElement("div"); r0.className = "s-row hr-drow"; r0.dataset.f = SCH.ctxField || DYN_CTX_FIELD;
    r0.innerHTML = `<label>${esc(SCH.ctxField || DYN_CTX_FIELD)}</label><select class="select"></select><small class="hr-dhelp">تتغير الخانات والصياغة بحسب السياق</small>`;
    const cs = r0.querySelector("select"); SCH.contexts.forEach(c => cs.append(new Option(c.label, c.id))); cs.value = ctx.id;
    cs.addEventListener("change", async () => {
      if (manual && !(await UI.confirm("تغيير سياق الخطاب يعيد إنشاء نصه بالصياغة الجديدة، وتضيع التعديلات اليدوية على النص. متابعة؟", { ok: "تغيير السياق" }))){ cs.value = ctx.id; return; }
      values[SCH.ctxField || DYN_CTX_FIELD] = cs.value; setManual(false); renderFields(); renderPaper(true);
    });
    b0.append(r0);
    const secs = SCH.sections.filter(s => s.id !== "basic"), known = new Set(SCH.sections.map(s => s.id));
    secs.forEach(s => {
      const fs = SCH.fields.filter(f => (f.section === s.id || (!known.has(f.section) && s.id === "details")) && inCtx(f, ctx.id));
      if (!fs.length) return;
      const body = sec(s.id, s.label);
      fs.forEach(f => body.append(dynRow(f, v)));
    });
    dynVisibility();
  }
  // field rows that depend on another field (the list under its switch) show only when it holds
  function dynVisibility(){
    const v = vals(draft());
    $("hrFields").querySelectorAll(".hr-drow[data-cond]").forEach(r => { r.hidden = !testCond(r.dataset.cond, v); });
    $("hrFields").querySelectorAll(".hr-dsec").forEach(d => {
      const rows = [...d.querySelectorAll(".hr-drow")].filter(r => !r.hidden), req = rows.filter(r => r.dataset.req && !present(r.dataset.f, v)).length;
      const n = d.querySelector(".hr-dsec-n"); n.textContent = req ? `${req} ناقصة` : ""; n.classList.toggle("warn", !!req);
    });
    $("hrFields").querySelectorAll(".hr-drow[data-after]").forEach(r => { const f = r.dataset.f, a = r.dataset.after, bad = values[f] && values[a] && values[f] < values[a]; r.classList.toggle("bad", !!bad); const e = r.querySelector(".hr-derr"); if (e) e.hidden = !bad; });
  }
  const dynChanged = () => { dynVisibility(); renderPaper(); };
  function dynRow(f, v){
    const row = document.createElement("div"); row.className = "s-row hr-drow" + (f.type === "toggle" ? " hr-dtog" : ""); row.dataset.f = f.id;
    if (f.cond) row.dataset.cond = f.cond; if (f.req) row.dataset.req = "1"; if (f.after) row.dataset.after = f.after;
    const id = "hrd-" + Math.random().toString(36).slice(2, 8), lbl = `<label for="${id}">${esc(f.label)}${f.req ? ' <b class="hr-req" title="إلزامية">*</b>' : ""}</label>`, help = f.help ? `<small class="hr-dhelp">${esc(f.help)}</small>` : "";
    const cur = values[f.id] ?? defOf(f);
    const bind = (el, ev = "input", get = () => el.value) => el.addEventListener(ev, () => { values[f.id] = get(); dynChanged(); });
    switch (f.type){
      case "long": { row.innerHTML = lbl + `<textarea class="input hr-grow" id="${id}" rows="2"></textarea>` + help; const ta = row.querySelector("textarea"); ta.value = cur; const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(320, ta.scrollHeight + 2) + "px"; }; ta.addEventListener("input", grow); setTimeout(grow); bind(ta); break; }
      case "number": row.innerHTML = lbl + `<input class="input" id="${id}" type="number" min="0" inputmode="numeric">` + help; row.querySelector("input").value = cur; bind(row.querySelector("input")); break;
      case "hdate": case "gdate": {
        row.innerHTML = lbl + `<input class="input" id="${id}" type="date"${f.type === "hdate" ? ' data-cal="islamic"' : ""}><small class="hr-dhelp hr-dday"></small><small class="hr-derr" hidden>لا يمكن أن يسبق تاريخ البداية</small>` + help;
        const inp = row.querySelector("input"), day = row.querySelector(".hr-dday"); inp.value = cur;
        const show = () => { day.textContent = inp.value ? dateOut(f.type, inp.value) : ""; };
        show(); inp.addEventListener("input", show); bind(inp); break; }
      case "select": row.innerHTML = lbl + `<select class="select" id="${id}"></select>` + help; { const s = row.querySelector("select"); s.append(new Option("—", "")); (f.options || []).forEach(o => s.append(new Option(o, o))); s.value = cur; bind(s, "change"); } break;
      case "toggle": row.innerHTML = `<label class="hr-sw"><input type="checkbox" role="switch" id="${id}"><span aria-hidden="true"></span><b>${esc(f.label)}</b></label>` + help; { const c = row.querySelector("input"); c.checked = cur === true || cur === "1" || cur === "true"; bind(c, "change", () => c.checked); } break;
      case "assoc": {
        row.innerHTML = lbl + `<select class="select" id="${id}"><option value="">— اختر الجمعية —</option></select>` + help;
        const s = row.querySelector("select"); (window.Assocs ? Assocs.list() : []).forEach(a => s.append(new Option(a.name, a.name)));
        s.value = $("hrAssoc").value.trim();
        s.addEventListener("change", () => { if (!s.value) return; $("hrAssoc").value = s.value; fillFromAssoc(s.value); renderFields(); renderPaper(); UI.toast("جُلبت بيانات الجمعية المسجلة. التعديل هنا يخص هذا الخطاب فقط"); });
        break; }
      case "closing": {
        row.innerHTML = lbl + `<select class="select" id="${id}"></select>`; const s = row.querySelector("select");
        const own = f.def; [...(own && !CLOSINGS.includes(own) ? [own] : []), ...CLOSINGS].forEach(x => s.append(new Option(x ? x.replace(/،+$/, "") : "بدون", x)));
        s.value = values[f.id] ?? own ?? CLOSINGS[0]; s.addEventListener("change", () => { values[f.id] = s.value; renderPaper(); ensureClosing(); }); break; }
      case "repeat": case "table": row.append(...rowsEditor(f, lbl, help)); break;
      default: row.innerHTML = lbl + `<input class="input" id="${id}" type="text"${f.sensitive ? ' inputmode="numeric" autocomplete="off"' : ""}>` + help; row.querySelector("input").value = cur; bind(row.querySelector("input"));
    }
    return row;
  }
  // a list of items (achievements, team members) or table rows (drivers and vehicles, custom details): add, edit, delete, reorder
  function rowsEditor(f, lbl, help){
    const ach = isAch(f) && window.Achievements;
    if (ach) f = { ...f, cols: Achievements.COLS };
    const wrap = document.createElement("div"); wrap.className = "hr-rows" + (ach ? " hr-ach" : "");
    const head = document.createElement("div"); head.className = "hr-rows-h"; head.innerHTML = lbl + help;
    const list = document.createElement("div"); list.className = "hr-rows-l";
    const get = () => arr(values[f.id]).map(r => ({ ...r }));
    const save = rows => { values[f.id] = rows; dynChanged(); };
    const paint = () => {
      const rows = get(); list.innerHTML = "";
      rows.forEach((r, i) => {
        const it = document.createElement("div"); it.className = "hr-ri";
        it.draggable = !!ach; it.dataset.i = i;
        it.innerHTML = `<div class="hr-ri-h">${ach ? `<label class="hr-ri-on"><input type="checkbox" data-on${r.on === false ? "" : " checked"}> إدراج</label>` : ""}<b>${esc(f.kv ? "خانة" : f.itemLabel || f.addLabel || "عنصر").replace(/^إضافة\s*/, "")} ${i + 1}</b><span><button type="button" data-a="up" aria-label="أعلى"${i ? "" : " disabled"}>↑</button><button type="button" data-a="down" aria-label="أسفل"${i < rows.length - 1 ? "" : " disabled"}>↓</button><button type="button" data-a="del" aria-label="حذف">×</button></span></div><div class="hr-ri-g"></div>`;
        const g = it.querySelector(".hr-ri-g");
        if (r.on === false) it.classList.add("off");
        (f.cols || []).forEach(c => { const l = document.createElement("label"); l.className = "hr-ri-f"; l.innerHTML = `<span>${esc(c.label)}${c.opt ? ' <i>اختياري</i>' : ""}</span><input class="input${c.bold ? " hr-bold" : ""}" type="text"${c.sensitive ? ' inputmode="numeric" autocomplete="off"' : ""}>`; const inp = l.querySelector("input"); inp.value = r[c.k] ?? "";
          inp.addEventListener("input", () => { const all = get(); all[i] = { ...all[i], [c.k]: inp.value }; values[f.id] = all; dynChanged(); }); g.append(l); });
        const onBox = it.querySelector("[data-on]"); if (onBox) onBox.addEventListener("change", () => { const all = get(); all[i] = { ...all[i], on: onBox.checked }; values[f.id] = all; it.classList.toggle("off", !onBox.checked); dynChanged(); achPv(); });
        it.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (!b) return; const all = get(); const a = b.dataset.a;
          if (a === "del") all.splice(i, 1); else { const j = a === "up" ? i - 1 : i + 1; if (j < 0 || j >= all.length) return; [all[i], all[j]] = [all[j], all[i]]; }
          save(all); paint(); });
        list.append(it);
      });
      achPv();
    };
    // achievements: the preview of the wording, the settings, select all / none, drag to reorder
    const pv = document.createElement("div"); pv.className = "hr-achpv";
    function achPv(){ if (!ach) return; const h = Achievements.html(get().filter(rowFilled), achFmt(f.id)); pv.innerHTML = `<span class="hr-achpv-t">معاينة التنسيق</span><div class="lt-achbox">${h || '<span class="muted-text">لا توجد إنجازات محددة</span>'}</div>`; }
    let dragI = null;
    if (ach){
      list.addEventListener("dragstart", e => { const it = e.target.closest(".hr-ri"); if (!it || e.target.closest("input")) return; dragI = +it.dataset.i; it.classList.add("drag"); try { e.dataTransfer.setData("text/plain", String(dragI)); } catch {} });
      list.addEventListener("dragover", e => { if (dragI != null && e.target.closest(".hr-ri")) e.preventDefault(); });
      list.addEventListener("drop", e => { const it = e.target.closest(".hr-ri"); if (dragI == null || !it) return; e.preventDefault(); const to = +it.dataset.i, all = get(); const [m] = all.splice(dragI, 1); all.splice(to, 0, m); dragI = null; save(all); paint(); });
      list.addEventListener("dragend", () => { dragI = null; list.querySelectorAll(".drag").forEach(x => x.classList.remove("drag")); });
    }
    const acts = document.createElement("div"); acts.className = "hr-rows-a";
    acts.innerHTML = `<button type="button" class="btn small">+ ${esc(f.addLabel || "إضافة")}</button>${f.source ? `<button type="button" class="btn small ghost">جلب من ملف الجمعية</button>` : ""}`;
    const [add, pull] = acts.querySelectorAll("button");
    let opts = null;
    if (ach){
      const fm = achFmt(f.id);
      opts = document.createElement("div"); opts.className = "hr-achopt";
      opts.innerHTML = `<div class="hr-achsel"><button type="button" class="linkbtn" data-sel="1">تحديد الكل</button><button type="button" class="linkbtn" data-sel="0">إلغاء تحديد الكل</button></div>
        <label class="s-check"><input type="checkbox" data-fm="year"${fm.year ? " checked" : ""}> إظهار السنة</label><label class="s-check"><input type="checkbox" data-fm="kashida"${fm.kashida ? " checked" : ""}> تمديد الحروف (الكشيدة)</label>
        <label class="hr-achdeg">درجة التمديد <select class="select" data-fm="degree"${fm.kashida ? "" : " disabled"}><option value="1"${fm.degree == 1 ? " selected" : ""}>خفيف</option><option value="2"${fm.degree == 2 ? " selected" : ""}>متوازن</option><option value="3"${fm.degree == 3 ? " selected" : ""}>واسع</option></select></label>
        <button type="button" class="btn small ghost hr-achfree" title="تصبح الإنجازات نصاً عادياً في الخطاب يمكن تعديل صياغته يدوياً، ولا تتغير بعدها من هذه الخانات">تحرير الصياغة يدوياً في الخطاب</button>`;
      opts.addEventListener("change", e => { const k = e.target.dataset.fm; if (!k) return; values[f.id + "#fmt"] = { ...achFmt(f.id), [k]: k === "degree" ? +e.target.value : e.target.checked }; const d = opts.querySelector('[data-fm="degree"]'); d.disabled = !values[f.id + "#fmt"].kashida; dynChanged(); achPv(); });
      opts.addEventListener("click", e => {
        const s = e.target.closest("[data-sel]"); if (s){ save(get().map(r => ({ ...r, on: s.dataset.sel === "1" }))); paint(); return; }
        if (e.target.closest(".hr-achfree")){
          // the list becomes ordinary text in this letter (bold ranks kept); later field changes no longer touch it
          const el = $("hrPaper").querySelector(`.lt-body [data-f="${CSS.escape(f.id)}"]`); if (!el || !el.classList.contains("lt-achbox")){ UI.toast("لا توجد قائمة إنجازات في الخطاب لتحريرها", "err"); return; }
          const free = document.createElement("span"); free.className = "lt-achbox lt-achfree"; free.innerHTML = el.innerHTML; el.replaceWith(free); setManual(true);
          UI.toast("أصبحت الإنجازات نصاً قابلاً للتعديل في الخطاب. المركز المحقق يبقى بخط عريض");
        }
      });
    }
    add.addEventListener("click", () => { const all = get(); all.push(Object.fromEntries((f.cols || []).map(c => [c.k, ""]))); save(all); paint(); const ins = list.querySelectorAll(".hr-ri:last-child input"); if (ins[0]) ins[0].focus(); });
    if (pull) pull.addEventListener("click", () => {
      const a = window.Assocs && (Assocs.byName ? Assocs.byName($("hrAssoc").value.trim()) : null), src = a && Array.isArray(a[f.source]) ? a[f.source].filter(rowFilled) : [];
      if (!src.length){ UI.toast(a ? "لا توجد إنجازات مسجلة في ملف هذه الجمعية" : "اختر الجمعية أولاً", "err"); return; }
      const k = r => ["rank", "name", "scope"].map(x => String(r[x] ?? "").replace(/\s+/g, " ").trim()).join("|");
      const have = new Set(get().map(k)); const add = src.map(r => ({ ...r })).filter(r => { const kk = k(r); if (have.has(kk)) return false; have.add(kk); return true; });
      if (!add.length){ UI.toast("كل إنجازات الجمعية مدرجة بالفعل"); return; }
      save(get().concat(add)); paint();
    });
    paint();
    wrap.append(head, ...(opts ? [opts] : []), list, acts, ...(ach ? [pv] : []));
    return [wrap];
  }

  /* ---------- the template editor: a dynamic template's contexts and fields ---------- */
  const FTYPES = [["text", "نص قصير"], ["long", "نص طويل"], ["number", "رقم"], ["hdate", "تاريخ هجري"], ["gdate", "تاريخ ميلادي"], ["select", "قائمة منسدلة"], ["toggle", "مفتاح تبديل"], ["repeat", "قائمة عناصر متكررة"], ["table", "جدول ديناميكي"], ["assoc", "اختيار جمعية"], ["closing", "عبارة الختام"]];
  const SOURCES = [["", "—"], ["license", "رقم الترخيص"], ["supervisor", "جهة الإشراف"], ["about", "النبذة"], ["field", "مجال العمل"], ["mission", "الرسالة"], ["awards", "الإنجازات"], ["shortName", "الاسم المختصر"], ["city", "المدينة"]];
  let edSch = null, edCtx = null;
  const colsText = cols => (cols || []).map(c => c.label + (c.opt ? "؟" : "")).join("، ");
  const parseCols = (s, old) => String(s || "").split(/[،,]/).map(x => x.trim()).filter(Boolean).map((x, i) => { const opt = /[؟?]$/.test(x), label = x.replace(/[؟?]$/, "").trim(), prev = (old || []).find(c => c.label === label); return { k: prev ? prev.k : "c" + i, label, ...(opt ? { opt: true } : {}), ...(prev && prev.sensitive ? { sensitive: true } : {}) }; });
  function schemaUI(){
    const box = $("hrEdSchema"); if (!box) return;
    box.hidden = !edSch; $("hrEdDyn").checked = !!edSch; if (!edSch){ box.innerHTML = ""; return; }
    const ctxOpts = edSch.contexts.map(c => `<option value="${esc(c.id)}"${c.id === edCtx ? " selected" : ""}>${esc(c.label)}</option>`).join("");
    box.innerHTML = `<div class="hr-sch-ctx"><b>سياقات الخطاب</b><p class="muted-text">الصياغة في المحرر أعلاه تخص السياق المختار هنا. استخدم <bdi>[[if اسم الخانة]]…[[/if]]</bdi> لنص يظهر فقط عند تعبئة الخانة.</p>
        <div class="hr-sch-cbar"><select class="select" id="hrSchCtx">${ctxOpts}</select><input class="input" id="hrSchCtxName" value="${esc((edSch.contexts.find(c => c.id === edCtx) || {}).label || "")}" aria-label="اسم السياق"><button type="button" class="btn small" id="hrSchCtxAdd">+ سياق</button><button type="button" class="btn small ghost" id="hrSchCtxDel">حذف السياق</button></div></div>
      <div class="hr-sch-f"><b>خانات القالب</b><div class="hr-sch-list">${edSch.fields.map((f, i) => `<details class="hr-sch-it" data-i="${i}"><summary><span>${esc(f.label)}</span><small>${esc((FTYPES.find(x => x[0] === f.type) || ["", f.type])[1])}${f.req ? " · إلزامية" : ""}</small><span class="hr-sch-mv"><button type="button" data-mv="-1"${i ? "" : " disabled"} aria-label="أعلى">↑</button><button type="button" data-mv="1"${i < edSch.fields.length - 1 ? "" : " disabled"} aria-label="أسفل">↓</button><button type="button" data-del aria-label="حذف">×</button></span></summary>
          <div class="hr-sch-g">
            <label>اسم الخانة<input class="input" data-k="label" value="${esc(f.label)}"></label>
            <label>معرّف المتغير<input class="input" data-k="id" value="${esc(f.id)}" title="يُكتب في النص بين قوسين مزدوجين"></label>
            <label>نوع الخانة<select class="select" data-k="type">${FTYPES.map(([k, l]) => `<option value="${k}"${k === f.type ? " selected" : ""}>${l}</option>`).join("")}</select></label>
            <label>القسم<select class="select" data-k="section">${edSch.sections.map(s => `<option value="${esc(s.id)}"${s.id === f.section ? " selected" : ""}>${esc(s.label)}</option>`).join("")}</select></label>
            <label>القيمة الافتراضية<input class="input" data-k="def" value="${esc(typeof f.def === "string" ? f.def : "")}"></label>
            <label>النص التوضيحي<input class="input" data-k="help" value="${esc(f.help || "")}"></label>
            <label>شرط الظهور<input class="input" data-k="cond" value="${esc(f.cond || "")}" placeholder="مثال: إدراج إنجازات الجمعية"></label>
            <label>مصدر البيانات<select class="select" data-k="source">${SOURCES.map(([k, l]) => `<option value="${k}"${k === (f.source || "") ? " selected" : ""}>${l}</option>`).join("")}</select></label>
            ${f.type === "select" ? `<label class="w">الخيارات (افصل بفاصلة)<input class="input" data-k="options" value="${esc((f.options || []).join("، "))}"></label>` : ""}
            ${f.type === "repeat" || f.type === "table" ? `<label class="w">الأعمدة (افصل بفاصلة، و«؟» بعد الاختياري)<input class="input" data-k="cols" value="${esc(colsText(f.cols))}"></label>` : ""}
            <label class="hr-sch-chk"><input type="checkbox" data-k="req"${f.req ? " checked" : ""}> إلزامية</label>
            <div class="w hr-sch-ctxs"><span>السياقات المرتبطة (بدون اختيار: كل السياقات)</span>${edSch.contexts.map(c => `<label class="s-check"><input type="checkbox" data-ctx="${esc(c.id)}"${(f.contexts || []).includes(c.id) ? " checked" : ""}> ${esc(c.label)}</label>`).join("")}</div>
          </div></details>`).join("")}</div>
        <button type="button" class="btn small" id="hrSchAdd">+ خانة جديدة</button></div>`;
  }
  // the editor's text belongs to the context shown; keep it before switching or saving
  function keepCtxBody(){ if (!edSch || !edCtx) return; const c = edSch.contexts.find(x => x.id === edCtx); if (c){ const ed = $("hrEdBody"); ed.querySelectorAll('font[size="7"]').forEach(x => x.removeAttribute("size")); c.body = clean(ed.innerHTML); c.html = true; } }
  function showCtxBody(){ const c = edSch && edSch.contexts.find(x => x.id === edCtx); if (c) $("hrEdBody").innerHTML = c.html ? clean(c.body) : plainToHtml(c.body); }
  function bindSchemaUI(){
    const box = $("hrEdSchema"); if (!box || box._bound) return; box._bound = true;
    $("hrEdDyn").addEventListener("change", e => {
      if (e.target.checked){ edSch = { ctxField: DYN_CTX_FIELD, contexts: [{ id: "general", label: "عام", body: clean($("hrEdBody").innerHTML), html: true }], sections: JSON.parse(JSON.stringify(DYN_TOWHOM.sections)), fields: fieldsOf(clean($("hrEdBody").innerHTML)).map(n => ({ id: n, label: n, type: n === CLOSING ? "closing" : kind0(n) === "date" ? "hdate" : kind0(n) === "number" ? "number" : kind0(n) === "long" ? "long" : "text", section: n === CLOSING ? "closing" : "details" })) }; edCtx = "general"; }
      else { keepCtxBody(); edSch = null; edCtx = null; }
      schemaUI();
    });
    box.addEventListener("change", e => {
      const t = e.target, it = t.closest("[data-i]");
      if (t.id === "hrSchCtx"){ keepCtxBody(); edCtx = t.value; showCtxBody(); schemaUI(); return; }
      if (t.id === "hrSchCtxName"){ const c = edSch.contexts.find(x => x.id === edCtx); if (c){ c.label = t.value.trim() || c.label; schemaUI(); } return; }
      if (!it) return; const f = edSch.fields[+it.dataset.i];
      if (t.dataset.ctx){ const s = new Set(f.contexts || []); t.checked ? s.add(t.dataset.ctx) : s.delete(t.dataset.ctx); f.contexts = [...s]; return; }
      const k = t.dataset.k; if (!k) return;
      if (k === "req") f.req = t.checked;
      else if (k === "options") f.options = t.value.split(/[،,]/).map(x => x.trim()).filter(Boolean);
      else if (k === "cols") f.cols = parseCols(t.value, f.cols);
      else if (k === "id"){ const nv = t.value.trim(); if (nv && !edSch.fields.some(x => x !== f && x.id === nv)) f.id = nv; else t.value = f.id; }
      else { if (t.value === "" && k !== "label") delete f[k]; else f[k] = t.value; if (k === "type"){ if ((f.type === "repeat" || f.type === "table") && !f.cols) f.cols = [{ k: "c0", label: "البيان" }, { k: "c1", label: "التفاصيل" }]; const open = it.open; schemaUI(); const again = box.querySelector(`[data-i="${it.dataset.i}"]`); if (again) again.open = open; } }
    });
    box.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "hrSchAdd"){ let n = 1; while (edSch.fields.some(f => f.id === "خانة " + n)) n++; edSch.fields.push({ id: "خانة " + n, label: "خانة " + n, type: "text", section: "details", contexts: edCtx ? [edCtx] : [] }); schemaUI(); const last = box.querySelector(".hr-sch-it:last-of-type"); if (last) last.open = true; return; }
      if (b.id === "hrSchCtxAdd"){ keepCtxBody(); const id = "c" + Date.now().toString(36); edSch.contexts.push({ id, label: "سياق جديد", body: "", html: true }); edCtx = id; showCtxBody(); schemaUI(); return; }
      if (b.id === "hrSchCtxDel"){ if (edSch.contexts.length < 2){ UI.toast("يبقى سياق واحد على الأقل", "err"); return; } edSch.contexts = edSch.contexts.filter(c => c.id !== edCtx); edSch.fields.forEach(f => { if (f.contexts) f.contexts = f.contexts.filter(x => x !== edCtx); }); edCtx = edSch.contexts[0].id; showCtxBody(); schemaUI(); return; }
      const it = b.closest("[data-i]"); if (!it) return; e.preventDefault(); const i = +it.dataset.i;
      if (b.dataset.del !== undefined){ edSch.fields.splice(i, 1); schemaUI(); return; }
      if (b.dataset.mv){ const j = i + +b.dataset.mv; if (j < 0 || j >= edSch.fields.length) return; [edSch.fields[i], edSch.fields[j]] = [edSch.fields[j], edSch.fields[i]]; schemaUI(); }
    });
  }

  function fillTplSelect(){
    const sel = $("hrTpl"); const keep = sel.value; sel.innerHTML = "";
    CATS.forEach(c => {
      const ts = templates.filter(t => (CATS.includes(t.category) ? t.category : "أخرى") === c); if (!ts.length) return;
      const g = document.createElement("optgroup"); g.label = c;
      ts.forEach(t => g.append(new Option(t.title, t.id))); sel.append(g);
    });
    if (templates.some(t => t.id === keep)) sel.value = keep;
    renderFields(); if (!manual) renderPaper();
  }
  const sharedHead = () => (signShared && signShared.defaultHead && heads.some(h => h.id === signShared.defaultHead)) ? signShared.defaultHead : "";
  function fillHeadSelect(){
    const sel = $("hrHead");
    let own = ""; try { own = localStorage.getItem(HEAD_KEY) || ""; } catch {}
    const keep = !P.heads ? sharedHead() : (sel.value || own || sharedHead());
    sel.innerHTML = ""; sel.append(new Option("بدون كليشة", ""));
    heads.forEach(h => sel.append(new Option(h.name, h.id)));
    sel.value = heads.some(h => h.id === keep) ? keep : "";
    sel.disabled = !P.heads && !P.admin;
    if (!editingLetter || editingLetter.kind === "request") renderPaper("head");
  }
  // shared letters settings (settings/letters): the admin's signer and letterhead are everyone's defaults
  function saveShared(patch){ if (P.admin && db) db.collection("settings").doc("letters").set({ ...patch, updatedAt: new Date().toISOString() }, { merge: true }).catch(e => console.error(e)); }
  function msg(t, k){ $("hrMsg").textContent = t || ""; $("hrMsg").className = "s-msg" + (k ? " " + k : ""); }

  /* ---------- toolbars: one over the letter, one in the template editor; each works on the editable area with the caret ---------- */
  let range = null;
  const EDIT_ROOTS = () => [$("hrPaper"), $("hrEdBody")].filter(Boolean);
  const elOf = n => n && (n.nodeType === 1 ? n : n.parentNode);
  const inPaper = n => { const el = elOf(n); return !!el && EDIT_ROOTS().some(r => r.contains(el)) && !!el.closest("[contenteditable=true]"); };
  document.addEventListener("selectionchange", () => {
    const s = getSelection(); if (s.rangeCount && inPaper(s.anchorNode)){ range = s.getRangeAt(0).cloneRange(); syncTools(); }
  });
  function restore(){ if (!range) return false; const s = getSelection(); s.removeAllRanges(); s.addRange(range); return true; }
  function exec(cmd, val){
    if (!restore()) return;
    document.execCommand("styleWithCSS", false, cmd !== "fontSize");
    document.execCommand(cmd, false, val ?? null);
    styleFields(cmd, val);
    afterEdit();
  }
  // values that come from the fields are locked pieces the browser's commands skip, so the
  // formatting is put on the piece itself (the whole value), and kept when the value changes
  // Ctrl+B / I / U go through the same path, so they also reach the values from the fields
  EDIT_ROOTS().forEach(r => r.addEventListener("keydown", e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const cmd = { b: "bold", i: "italic", u: "underline" }[e.key.toLowerCase()] || { KeyB: "bold", KeyI: "italic", KeyU: "underline" }[e.code];
    if (!cmd) return;
    const s = getSelection(); if (s.rangeCount) range = s.getRangeAt(0).cloneRange();
    e.preventDefault(); exec(cmd);
  }));
  function fieldsInRange(){
    if (!range) return [];
    const inner = n => { const e = elOf(n); return e && e.closest(".lt-in"); };
    const a = inner(range.startContainer); if (a && a === inner(range.endContainer) && !range.collapsed) return []; // part of a typed value: the browser handles it
    return EDIT_ROOTS().flatMap(r => [...r.querySelectorAll("[data-f]")]).filter(el => !el.parentElement.closest("[data-f]") && range.intersectsNode(el));
  }
  function styleFields(cmd, val){
    const els = fieldsInRange(); if (!els.length) return;
    const cs = el => getComputedStyle(el.querySelector(".lt-v") || el);
    const deco = (el, line) => { const set = new Set((el.style.textDecorationLine || "").split(" ").filter(x => x && x !== "none")); const on = cs(el).textDecorationLine.includes(line); on ? set.delete(line) : set.add(line); el.style.textDecorationLine = [...set].join(" ") || "none"; };
    const allOn = test => els.every(el => test(cs(el)));
    const bold = allOn(c => parseInt(c.fontWeight, 10) >= 600), ital = allOn(c => c.fontStyle === "italic");
    els.forEach(el => {
      const parts = [el, ...el.querySelectorAll(".lt-v")];
      if (cmd === "bold") parts.forEach(x => { x.style.fontWeight = bold ? "400" : "700"; });
      else if (cmd === "italic") el.style.fontStyle = ital ? "normal" : "italic";
      else if (cmd === "underline") deco(el, "underline");
      else if (cmd === "strikeThrough") deco(el, "line-through");
      else if (cmd === "foreColor") el.style.color = val;
      else if (cmd === "hiliteColor") el.style.backgroundColor = val;
      else if (cmd === "fontName") el.style.fontFamily = `"${val}"`;
      else if (cmd === "size") el.style.fontSize = val + "px";
      else if (cmd === "removeFormat") parts.forEach(x => x.removeAttribute("style"));
    });
    if ($("hrPaper").contains(els[0]) && !manual) setManual(true);
  }
  function afterEdit(){
    const s = getSelection(); if (s.rangeCount && inPaper(s.anchorNode)) range = s.getRangeAt(0).cloneRange();
    if (range && $("hrPaper").contains(range.startContainer) && !manual) setManual(true);
    syncTools();
  }
  function setSize(px){
    if (!restore()) return;
    document.execCommand("styleWithCSS", false, false);
    document.execCommand("fontSize", false, "7");
    EDIT_ROOTS().forEach(r => r.querySelectorAll('font[size="7"]').forEach(f => { const s = document.createElement("span"); s.style.fontSize = px + "px"; s.innerHTML = f.innerHTML; f.replaceWith(s); }));
    styleFields("size", px);
    afterEdit();
  }
  // alignment set on the paragraphs themselves (the browser command does not override the page's own paragraph styles)
  const ALIGN = { justifyRight: "right", justifyCenter: "center", justifyLeft: "left", justifyFull: "justify" };
  const BLOCKS = "p,h3,h4,li,td,th,div";
  function curBlocks(){
    if (!range) return [];
    const host = elOf(range.startContainer) && elOf(range.startContainer).closest("[contenteditable=true]"); if (!host) return [];
    const own = n => { const b = elOf(n) && elOf(n).closest(BLOCKS); return b && host.contains(b) && b !== host ? b : null; };
    if (range.collapsed){ const b = own(range.startContainer); return b ? [b] : []; }
    const list = [...host.querySelectorAll(BLOCKS)].filter(b => range.intersectsNode(b) && !b.querySelector(BLOCKS.split(",").map(x => ":scope " + x).join(",")));
    return list.length ? list : [own(range.startContainer)].filter(Boolean);
  }
  function setAlign(v){
    if (!restore()) return;
    let blocks = curBlocks();
    if (!blocks.length){ document.execCommand("formatBlock", false, "p"); const s = getSelection(); if (s.rangeCount) range = s.getRangeAt(0).cloneRange(); blocks = curBlocks(); }
    blocks.forEach(b => { b.style.textAlign = v; });
    afterEdit();
  }
  function cellNow(){ const s = getSelection(); const n = s.rangeCount ? s.anchorNode : null; return n && inPaper(n) ? elOf(n).closest("td,th") : null; }
  function syncTools(){
    const td = cellNow();
    document.querySelectorAll(".hr-tools [data-tbl]").forEach(b => { b.disabled = !td; });
    const blk = curBlocks()[0], al = blk ? getComputedStyle(blk).textAlign : "";
    Object.entries(ALIGN).forEach(([c, v]) => document.querySelectorAll(`.hr-tools [data-cmd="${c}"]`).forEach(b => b.setAttribute("aria-pressed", blk && (al === v || (v === "right" && al === "start")) ? "true" : "false")));
    ["bold", "italic", "underline", "strikeThrough", "insertUnorderedList", "insertOrderedList"].forEach(c => {
      let on = false; try { on = document.queryCommandState(c); } catch {}
      document.querySelectorAll(`.hr-tools [data-cmd="${c}"]`).forEach(b => b.setAttribute("aria-pressed", on ? "true" : "false"));
    });
  }
  function fontList(){
    const set = new Set(Object.keys((window.SiteSettings && SiteSettings.FONTS) || {}));
    (window.appFonts || []).forEach(f => set.add(f.group || f.family));
    ["Sakkal Majalla", "Traditional Arabic", "Arial", "Times New Roman"].forEach(f => set.add(f));
    ["hrFont", "hrEdFont"].forEach(id => {
      const sel = $(id); if (!sel) return;
      const keep = sel.value; sel.innerHTML = ""; sel.append(new Option("الخط", ""));
      [...set].forEach(f => { const o = new Option(f, f); o.style.fontFamily = `"${f}"`; sel.append(o); });
      sel.value = keep;
    });
  }
  window.addEventListener("app:fonts", fontList);
  // the template editor gets a copy of the letter toolbar, without the header and footer buttons
  (function copyToolbar(){
    const src = $("hrTools"), host = $("hrEdTools"); if (!src || !host) return;
    host.innerHTML = src.innerHTML.replace(/id="hr/g, 'id="hrEd');
    host.querySelectorAll("#hrEdHdrBtn,#hrEdFtrBtn").forEach(b => b.remove());
  })();
  function bindToolbar(P){
    const T = $(P + "Tools"); if (!T) return;
    T.querySelectorAll("button[data-cmd]").forEach(b => {
      b.addEventListener("mousedown", e => e.preventDefault());
      b.addEventListener("click", () => ALIGN[b.dataset.cmd] ? setAlign(ALIGN[b.dataset.cmd]) : exec(b.dataset.cmd, b.dataset.val));
    });
    $(P + "Font").addEventListener("change", e => { const f = e.target.value; if (!f) return; if (window.SiteSettings) SiteSettings.loadFont(f); exec("fontName", f); e.target.value = ""; });
    $(P + "Size").addEventListener("change", e => { const v = +e.target.value; if (v) setSize(v); e.target.value = ""; });
    $(P + "Block").addEventListener("change", e => { const v = e.target.value; if (v) exec("formatBlock", v); e.target.value = ""; });
    $(P + "Color").addEventListener("input", e => exec("foreColor", e.target.value));
    $(P + "Hilite").addEventListener("input", e => exec("hiliteColor", e.target.value));
    // table: pick a size from a grid
    const grid = $(P + "TblGrid"), pop = $(P + "TblPop"), btn = $(P + "TblBtn");
    for (let r = 1; r <= 8; r++) for (let c = 1; c <= 8; c++){ const i = document.createElement("i"); i.dataset.r = r; i.dataset.c = c; grid.append(i); }
    grid.addEventListener("mouseover", e => {
      const i = e.target.closest("i"); if (!i) return;
      grid.querySelectorAll("i").forEach(x => x.classList.toggle("on", +x.dataset.r <= +i.dataset.r && +x.dataset.c <= +i.dataset.c));
      $(P + "TblSize").textContent = `${i.dataset.c} × ${i.dataset.r}`;
    });
    grid.addEventListener("mousedown", e => e.preventDefault());
    grid.addEventListener("click", e => {
      const i = e.target.closest("i"); if (!i) return;
      const row = `<tr>${"<td><br></td>".repeat(+i.dataset.c)}</tr>`;
      exec("insertHTML", `<table class="lt-table"><tbody>${row.repeat(+i.dataset.r)}</tbody></table><p><br></p>`);
      pop.hidden = true;
    });
    btn.addEventListener("mousedown", e => e.preventDefault());
    btn.addEventListener("click", () => { pop.hidden = !pop.hidden; });
    document.addEventListener("click", e => { if (!e.target.closest(`#${P}TblPop,#${P}TblBtn`)) pop.hidden = true; });
    T.querySelectorAll("[data-tbl]").forEach(b => {
      b.addEventListener("mousedown", e => e.preventDefault());
      b.addEventListener("click", () => {
        const td = cellNow(); if (!td) return;
        const tr = td.parentNode, table = td.closest("table"), ci = [...tr.children].indexOf(td);
        const a = b.dataset.tbl;
        if (a === "row"){ const n = tr.cloneNode(true); n.querySelectorAll("td,th").forEach(x => { x.innerHTML = "<br>"; }); tr.after(n); }
        if (a === "col") table.querySelectorAll("tr").forEach(r => { const x = document.createElement("td"); x.innerHTML = "<br>"; (r.children[ci] || r.lastChild).after(x); });
        if (a === "delrow"){ if (table.rows.length > 1) tr.remove(); else table.remove(); }
        if (a === "delcol"){ if (tr.children.length > 1) table.querySelectorAll("tr").forEach(r => r.children[ci] && r.children[ci].remove()); else table.remove(); }
        if (a === "del") table.remove();
        if (a === "up"){ const prev = table.previousElementSibling; if (prev) prev.before(table); }
        if (a === "down"){ const next = table.nextElementSibling; if (next) next.after(table); }
        afterEdit();
      });
    });
  }
  bindToolbar("hr"); bindToolbar("hrEd");
  /* table borders: drag between two columns to change their widths, or under a row to change its height */
  const EDGE = 5;
  function tableEdge(e){
    const td = e.target.closest && e.target.closest(".lt-table td, .lt-table th");
    if (!td || !$("hrPaper").contains(td) || !td.closest("[contenteditable=true]")) return null;
    const r = td.getBoundingClientRect();
    // right to left: a cell's left edge borders the next cell in the row
    if (e.clientX - r.left <= EDGE && td.nextElementSibling) return { type: "col", td };
    if (r.right - e.clientX <= EDGE && td.previousElementSibling) return { type: "col", td: td.previousElementSibling };
    if (r.bottom - e.clientY <= EDGE) return { type: "row", td };
    return null;
  }
  function ensureCols(table){
    let cg = table.querySelector("colgroup");
    const first = table.rows[0]; if (!first) return [];
    const n = first.cells.length;
    if (!cg || cg.children.length !== n){
      if (cg) cg.remove();
      const tw = table.getBoundingClientRect().width;
      cg = document.createElement("colgroup");
      [...first.cells].forEach(c => { const col = document.createElement("col"); col.style.width = (c.getBoundingClientRect().width / tw * 100).toFixed(2) + "%"; cg.append(col); });
      table.prepend(cg);
    }
    table.style.tableLayout = "fixed";
    return [...cg.children];
  }
  $("hrPaper").addEventListener("mousemove", e => {
    if (e.buttons) return;
    const ed = tableEdge(e);
    $("hrPaper").classList.toggle("rs-col", !!ed && ed.type === "col");
    $("hrPaper").classList.toggle("rs-row", !!ed && ed.type === "row");
  });
  $("hrPaper").addEventListener("pointerdown", e => {
    const ed = tableEdge(e); if (!ed) return;
    e.preventDefault(); e.stopPropagation();
    const el = e.target; try { el.setPointerCapture(e.pointerId); } catch {}
    const k = parseFloat(getComputedStyle($("hrPaper")).getPropertyValue("--k")) || 1;
    const table = ed.td.closest("table"), sx = e.clientX, sy = e.clientY;
    let move;
    if (ed.type === "col"){
      const cols = ensureCols(table), i = [...ed.td.parentNode.children].indexOf(ed.td);
      const tw = table.getBoundingClientRect().width;
      const cells = [...table.rows[0].cells], w0 = cells[i].getBoundingClientRect().width, w1 = cells[i + 1].getBoundingClientRect().width;
      move = ev => {
        const d = Math.max(20 - w0, Math.min(w1 - 20, sx - ev.clientX)); // dragging left widens this column
        cols[i].style.width = ((w0 + d) / tw * 100).toFixed(2) + "%";
        cols[i + 1].style.width = ((w1 - d) / tw * 100).toFixed(2) + "%";
      };
    } else {
      const tr = ed.td.parentNode, h0 = tr.getBoundingClientRect().height;
      move = ev => { tr.style.height = Math.max(18, (h0 + ev.clientY - sy) / k) + "px"; };
    }
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); afterEdit(); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
  }, true);

  $("hrHdrBtn").addEventListener("click", () => { showHdr = !showHdr; $("hrHdrBtn").setAttribute("aria-pressed", showHdr ? "true" : "false"); renderPaper("head"); });
  $("hrFtrBtn").addEventListener("click", () => { showFtr = !showFtr; $("hrFtrBtn").setAttribute("aria-pressed", showFtr ? "true" : "false"); renderPaper("head"); });

  /* ---------- print ---------- */
  function printParts(L, head, parts){
    const area = $("hrPrintArea");
    area.innerHTML = `<article class="hr-paper print" style='${paperStyle(head)}'>${paperInner(L, head, parts, false)}</article>`;
    document.body.classList.add("printing-hr");
    const done = () => { document.body.classList.remove("printing-hr"); area.innerHTML = ""; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    setTimeout(() => window.print(), 80);
  }
  const PDF_LIBS = ["https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js", "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"];
  let pdfLibs = null;
  function loadPdfLibs(){
    if (window.html2canvas && window.jspdf) return Promise.resolve();
    return pdfLibs ||= Promise.all(PDF_LIBS.map(src => new Promise((res, rej) => {
      const el = document.createElement("script"); el.src = src; el.async = false; el.onload = res;
      el.onerror = () => { pdfLibs = null; rej(new Error("lib_load")); }; document.head.append(el);
    })));
  }
  const pdfName = L => {
    const to = ((L.fields || {})["الجهة الموجه لها"] || L.employee || "").trim();
    return `${L.ref ? String(L.ref).replace("/", "-") + " - " : ""}${L.title || "خطاب"}${to ? " - " + to : ""}`.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 120) + ".pdf";
  };
  async function savePdf(L, head, parts){
    UI.toast("جارٍ تجهيز ملف PDF…");
    try {
      await loadPdfLibs();
      const host = document.createElement("div"); host.className = "pdf-host";
      host.innerHTML = `<article class="hr-paper" style='${paperStyle(head)}'>${paperInner(L, head, parts, false)}</article>`;
      document.body.append(host);
      const paper = host.firstElementChild;
      placeSeal(paper);
      await document.fonts.ready;
      await Promise.all([...paper.querySelectorAll("img")].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
      await new Promise(r => setTimeout(r, 120));
      const canvas = await html2canvas(paper, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
      const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      const pageH = canvas.width * 297 / 210;
      if (canvas.height <= pageH + 4) pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
      else for (let y = 0, i = 0; y < canvas.height - 4; y += pageH, i++){ const s = document.createElement("canvas"); s.width = canvas.width; s.height = Math.min(pageH, canvas.height - y); const g = s.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, s.width, s.height); g.drawImage(canvas, 0, -y); if (i) pdf.addPage(); pdf.addImage(s.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, s.height * 210 / s.width); }
      pdf.save(pdfName(L));
      host.remove();
      UI.toast("حُفظ ملف PDF");
    } catch (e){ console.error(e); document.querySelectorAll(".pdf-host").forEach(x => x.remove()); UI.toast(e && e.message === "lib_load" ? "تعذّر تحميل أداة PDF. تأكد من الإنترنت" : "تعذّر إنشاء ملف PDF", "err"); }
  }
  /* ---------- preview: the page at full size, zoomable, with print and PDF ---------- */
  const PAGE_W = 210 * 96 / 25.4, PAGE_H = 297 * 96 / 25.4;
  let pv = null, pvZoom = "fit";
  function preview(L, head, parts, opts = {}){
    pv = { L, head, parts };
    $("pvTitle").textContent = opts.title || L.title || "معاينة الخطاب";
    const paper = $("pvPaper");
    paper.setAttribute("style", paperStyle(head)); paper.innerHTML = paperInner(L, head, parts, false);
    $("pvPrint").hidden = opts.print === false; $("pvPdf").hidden = opts.pdf === false || !P.pdf;
    $("pv").hidden = false; document.body.classList.add("pv-open");
    pvZoom = "fit"; zoomTo(); placeSeal(paper);
    setTimeout(() => $("pvClose").focus(), 30);
  }
  function zoomTo(){
    const st = $("pvStage");
    const k = pvZoom === "fit" ? Math.min((st.clientWidth - 48) / PAGE_W, (st.clientHeight - 48) / PAGE_H) : pvZoom;
    $("pvPaper").style.setProperty("--k", k);
    $("pvSizer").style.width = PAGE_W * k + "px"; $("pvSizer").style.height = PAGE_H * k + "px";
    $("pvPct").textContent = Math.round(k * 100) + "%";
    $("pvFit").setAttribute("aria-pressed", pvZoom === "fit" ? "true" : "false");
  }
  function closePreview(){ $("pv").hidden = true; document.body.classList.remove("pv-open"); pv = null; }
  $("pvClose").addEventListener("click", closePreview);
  $("pv").addEventListener("click", e => { if (e.target === $("pvStage")) closePreview(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("pv").hidden) closePreview(); });
  const curK = () => parseFloat($("pvPaper").style.getPropertyValue("--k")) || 1;
  $("pvIn").addEventListener("click", () => { pvZoom = Math.min(2, Math.round((curK() + 0.1) * 10) / 10); zoomTo(); });
  $("pvOut").addEventListener("click", () => { pvZoom = Math.max(0.3, Math.round((curK() - 0.1) * 10) / 10); zoomTo(); });
  $("pvFit").addEventListener("click", () => { pvZoom = "fit"; zoomTo(); });
  $("pv100").addEventListener("click", () => { pvZoom = 1; zoomTo(); });
  window.addEventListener("resize", () => { if (!$("pv").hidden && pvZoom === "fit") zoomTo(); });
  $("pvPrint").addEventListener("click", () => { if (pv) printParts(pv.L, pv.head, pv.parts); });
  $("pvPdf").addEventListener("click", () => { if (pv) savePdf(pv.L, pv.head, pv.parts); });
  // a template shown with its default values and today's date
  function previewTemplate(t){
    const head = curHead(), prevSch = SCH; SCH = schOf(t);
    if (SCH){ const c = SCH.contexts[0]; t = { ...t, body: c.body, html: !!c.html }; }
    const L = { title: t.title, body: t.body, html: !!t.html, date: ymd(new Date()), assoc: $("hrAssoc").value.trim(), fields: defaultsOf(t.body), signName: $("hrSignName").value.trim(), signRole: $("hrSignRole").value.trim() };
    preview(L, head, { title: esc(t.title), body: genBody(t.body, vals(L), !!t.html), sign: genSign(L, {}), ...headParts(head) }, { title: `قالب: ${t.title}`, print: false, pdf: false });
    refreshConds($("pvPaper"), vals(L)); SCH = prevSch;
  }
  function previewHead(h){
    const L = { assoc: "جمعية البر الخيرية", date: ymd(new Date()), ref: "001/1448", signRole: "المدير التنفيذي", signName: "", fields: { "الجهة الموجه لها": "الجهة الموجه لها الخطاب" } };
    preview(L, h, { showSig: true, showStamp: true, title: "عنوان الخطاب", body: "<p>هذا نص تجريبي يوضح مكان المحتوى داخل الكليشة.</p><p>السلام عليكم ورحمة الله وبركاته، وبعد:</p>", sign: genSign(L, {}), hdr: h.hdr || "", ftr: h.ftr || "" }, { title: `كليشة: ${h.name}`, print: false, pdf: false });
  }
  function partsOf(L, head){
    return L.parts ? { ...L.parts, title: clean(L.parts.title), body: clean(L.parts.body), sign: clean(L.parts.sign), hdr: clean(L.parts.hdr), ftr: clean(L.parts.ftr) }
      : { title: esc(L.title), body: genBody(L.body, vals(L), !!L.html), sign: genSign(L, L), ...headParts(head) };
  }
  function printLetter(L){ // from the log: the saved page
    const head = heads.find(h => h.id === L.headId) || null;
    printParts(L, head, partsOf(L, head));
  }
  async function saveAndPrint(){
    if (!db){ msg("سجّل الدخول لحفظ الخطاب", "err"); return; }
    if (editingLetter && editingLetter.kind === "request"){
      const btn = $("hrSave"); btn.disabled = true;
      try { await editingLetter.onSave(window.HRLetters.snapshot()); } catch (e){ console.error(e); UI.toast("تعذّر الحفظ", "err"); }
      finally { btn.disabled = false; }
      return;
    }
    if (!canIssue){ UI.alert("صلاحيتك رفع الخطاب للاعتماد. استخدم «رفع للاعتماد»."); return; }
    const t = curTpl(); if (!t){ msg("اختر نوع الخطاب", "err"); return; }
    if (schOf(t) && !(await dynOk())) return;
    if (!(await pageOk())) return;
    const L = draft();
    if (!L.assoc && !curHead()){ msg("اكتب اسم الجمعية أو اختر كليشة", "err"); $("hrAssoc").focus(); return; }
    const btn = $("hrSave"); btn.disabled = true; msg("جارٍ الحفظ…");
    try {
      L.employee = L.fields["اسم الموظف"] || ""; L.parts = grab();
      if (editingLetter){
        const E = editingLetter;
        const now = new Date().toISOString();
        // what the letter carried from its approval stays with it
        const keep = {}; ["requestId", "approvedBy", "approvals", "status", "cancelReason", "cancelNote", "cancelledBy", "cancelledAt"].forEach(k => { if (E[k] !== undefined) keep[k] = E[k]; });
        Object.assign(L, keep, { no: E.no, year: E.year, ref: E.ref, createdAt: E.createdAt, createdBy: E.createdBy || "", updatedAt: now, updatedBy: me, edits: (E.edits || 0) + 1 });
        // the wording before this edit is kept as a version
        const prev = { ...E }; delete prev.id; delete prev.kind;
        const ref = db.collection("hrLetters").doc(E.id), b = db.batch();
        b.set(ref.collection("versions").doc(), { ...prev, versionAt: now, versionBy: me });
        b.set(ref, L);
        await b.commit();
        editingLetter = { ...L, id: E.id };
        msg(""); UI.toast(`حُفظ تعديل الخطاب ${L.ref}`);
      } else {
        const year = hijriYear(parseDay(L.date));
        const counter = db.collection("hrMeta").doc("counter");
        const no = await db.runTransaction(async tx => {
          const d = await tx.get(counter);
          const last = d.exists && d.data().year === year ? d.data().last || 0 : 0;
          tx.set(counter, { year, last: last + 1 });
          return last + 1;
        });
        L.no = no; L.year = year; L.ref = `${String(no).padStart(3, "0")}/${year}`;
        L.createdAt = new Date().toISOString(); L.createdBy = me;
        const r = await db.collection("hrLetters").add(L);
        // later changes to this letter keep its number
        if (P.editIssued) setEditing({ ...L, id: r.id });
        msg(""); UI.toast(`حُفظ الخطاب برقم ${L.ref}`);
      }
      renderPaper(); // show the number on the page
      printParts(L, curHead(), L.parts);
    } catch (e){ console.error(e); msg("تعذّر حفظ الخطاب. حاول مرة أخرى", "err"); }
    finally { btn.disabled = false; }
  }

  /* ---------- editing an issued letter ---------- */
  function setEditing(l){
    if (!l && !layout) layout = newLayout(); // a new letter always starts with the new page layout
    editingLetter = l;
    const req = !!(l && l.kind === "request");
    $("hrEditing").hidden = !l;
    if (l) $("hrEditingText").textContent = req ? `تعديل الطلب: ${l.label}` : `تعديل الخطاب ${l.ref} · يُحفظ بنفس الرقم`;
    $("hrSave").textContent = req ? (l.saveText || "حفظ") : l ? "حفظ التعديل وطباعة" : "حفظ وطباعة";
    $("hrSave").hidden = !req && !canIssue;
    $("hrPrint").hidden = !P.printDraft;
    $("hrSubmit").hidden = req || !submitOn;
  }
  async function openLetter(l, opts){
    if (manual && !editingLetter && !(opts && opts.force) && !(await UI.confirm("فتح الخطاب للتعديل يستبدل الخطاب المفتوح الآن. متابعة؟", { ok: "فتح" }))) return;
    // its template, or a stand-in made from the letter itself when the template was deleted
    let t = templates.find(x => x.id === l.templateId);
    if (!t){ t = { id: "letter-" + l.id, title: l.title, body: l.body || "", html: !!l.html, category: "أخرى", order: 1e15 }; templates = templates.filter(x => !String(x.id).startsWith("letter-")).concat(t); fillTplSelect(); }
    $("hrTpl").value = t.id;
    if ([...$("hrHead").options].some(o => o.value === (l.headId || ""))) $("hrHead").value = l.headId || "";
    $("hrAssoc").value = l.assoc || ""; $("hrDate").value = l.date || ymd(new Date());
    if (l.signRole != null) $("hrSignRole").value = l.signRole; if (l.signName != null) $("hrSignName").value = l.signName;
    $("hrShowSig").checked = l.showSig !== false; $("hrShowStamp").checked = l.showStamp !== false;
    Object.keys(values).forEach(k => delete values[k]); Object.assign(values, l.fields || {});
    layout = l.layout && l.layout.vars ? JSON.parse(JSON.stringify(l.layout)) : null;
    if (l.parts){ showHdr = l.parts.showHdr !== false; showFtr = l.parts.showFtr !== false; }
    setEditing(opts && opts.request ? { kind: "request", label: opts.label, saveText: opts.saveText, onSave: opts.onSave } : l); setTab("new"); renderFields();
    if (l.parts){
      // the page exactly as it was saved; field values keep following their fields
      const head = curHead(), paper = $("hrPaper");
      paper.setAttribute("style", paperStyle(head));
      paper.innerHTML = paperInner(draft(), head, { ...l.parts, title: clean(l.parts.title), body: clean(l.parts.body), sign: clean(l.parts.sign), hdr: clean(l.parts.hdr), ftr: clean(l.parts.ftr), sealPos: null, sealSize: null }, P.editText, P.seal);
      refreshConds(paper, vals(draft()));
      setManual(true); fit(); placeSeal(paper); scheduleFit(60);
    } else { setManual(false); renderPaper(true); }
    msg(""); window.scrollTo(0, 0);
  }

  // without «view all», only this user's letters are asked for (the database rules refuse the whole log)
  let lettersUnsub = null, lettersAll = null, lettersReady = false;
  function subLetters(){
    if (!db || lettersAll === !!P.viewLog) return;
    lettersAll = !!P.viewLog;
    if (lettersUnsub) lettersUnsub();
    const q = lettersAll ? db.collection("hrLetters") : db.collection("hrLetters").where("createdBy", "==", me);
    lettersUnsub = q.onSnapshot(snap => { letters = snap.docs.map(x => ({ id: x.id, ...x.data() })); renderLog(); lettersReady = true; window.dispatchEvent(new CustomEvent("app:letters", { detail: letters })); }, e => console.error(e));
  }
  function applyPerms(){
    // tabs and tools the user may not use disappear
    document.querySelector('[data-hrtab="tpl"]').hidden = !P.templates;
    document.querySelector('[data-hrtab="heads"]').hidden = !P.heads;
    const on = document.querySelector("[data-hrtab][aria-selected=true]");
    if (on && on.hidden) setTab("new");
    $("hrTools").hidden = !P.editText;
    $("hrPdf").hidden = !P.pdf;
    fillHeadSelect();
    $("hrSignFields").hidden = !P.sign;
    $("hrSignDetails").hidden = !P.sign && !P.seal;
    $("hrSignNote").textContent = P.admin ? "ما تكتبه هنا يصير صفة واسم المعتمد في خطابات كل المستخدمين" : "تعديلك هنا يخص خطاباتك في هذا المتصفح";
    useSharedSign();
    $("hrSealBox").hidden = !db || !P.seal; $("hrSealSignin").hidden = !!db || !P.seal;
    $("hrSealSection").hidden = !P.seal;
    $("hrBulkDel").hidden = !P.deleteLog; $("hrSelAll").closest("label").hidden = !P.deleteLog;
    if (!P.deleteLog) picked.clear();
    setEditing(editingLetter);
    if (curTpl()) renderPaper("head");
    renderLog();
    try { subLetters(); } catch (e){ console.error(e); }
  }
  /* ---------- API for js/requests.js ---------- */
  let canIssue = true, submitOn = false;
  window.HRLetters = {
    // the letters this person may see (all of them with «view all», otherwise their own): the one listener, shared with
    // the dashboard (js/home.js) and the tasks (js/tasks.js), which listen to "app:letters"
    letters: () => letters.slice(), lettersReady: () => lettersReady,
    // the letterheads (الكليشات) for other official documents (js/doc-engine.js): the list, and one page's header, footer and date frame
    // drawn by the same code as the letters (never editable); L gives the frame its date, number and first line
    heads: () => heads.slice(),
    headShell(head, L = {}){
      const m = (head && head.margins) || { top: 22, bottom: 22, side: 20 }, fr = head && head.frame && head.frame.image ? head.frame : null;
      return {
        margins: { top: +m.top || 0, bottom: +m.bottom || 0, right: +(m.right ?? m.side) || 0, left: +(m.left ?? m.side) || 0, safe: +(m.safe ?? 10) || 0, side: +m.side || 0 },
        hdr: head && head.hdr ? `<div class="lt-hdr" style="top:6mm;inset-inline:${m.side}mm;min-height:${Math.max(8, m.top - 10)}mm">${clean(head.hdr)}</div>` : "",
        ftr: head && head.ftr ? `<div class="lt-ftr" style="bottom:6mm;inset-inline:${m.side}mm;min-height:${Math.max(8, m.bottom - 10)}mm">${clean(head.ftr)}</div>` : "",
        frame: fr ? `<div class="lt-frame" style="top:${fr.y}mm;left:${fr.x}mm;width:${fr.w}mm"><img src="${fr.image}" alt=""><div class="lt-frame-t" style="padding:${fr.padTop}mm ${fr.padSide}mm 0;font-size:${fr.fontSize}px">${frameHtml(L, fr)}</div></div>` : "",
      };
    },
    loadPdfLibs: () => loadPdfLibs(),
    openHeads(){ location.hash = "#/hr/letters"; setTimeout(() => setTab("heads"), 60); },
    // from إدارة الجمعيات: the letters issued for an association, and a new letter already set to it
    logFor(name){ location.hash = "#/hr/letters"; setTimeout(() => { setTab("log"); fillLogFilters(); const f = $("hrFAssoc"); if ([...f.options].some(x => x.value === name)){ f.value = name; $("hrLogQ").value = ""; } else { f.value = ""; $("hrLogQ").value = name; } renderLog(); }, 60); },
    newFor(name){ location.hash = "#/hr/letters"; setTimeout(() => { setTab("new"); $("hrAssoc").value = name; $("hrAssoc").dispatchEvent(new Event("input", { bubbles: true })); $("hrAssoc").dispatchEvent(new Event("change", { bubbles: true })); }, 60); },
    snapshot(){ const L = draft(); L.employee = L.fields["اسم الموظف"] || ""; L.parts = grab(); return L; },
    clear(){ setEditing(null); Object.keys(values).forEach(k => delete values[k]); setManual(false); renderFields(); renderPaper(true); msg(""); },
    open: (l, opts) => openLetter(l, { force: true, ...(opts || {}) }),
    paper(L){ const head = heads.find(h => h.id === L.headId) || null; return { style: paperStyle(head), html: paperInner(L, head, partsOf(L, head), false) }; },
    print: L => printLetter(L),
    // approved=false (a request still under review): no signature or stamp yet
    finalize(L0, approved = true){
      const L = JSON.parse(JSON.stringify(L0 || {}));
      // people without access to the stamp itself see it on their own approved letter, from the copy saved at the final approval
      if (approved && L.sealSnap && !seal.sig && !seal.stamp) seal = { ...seal, ...L.sealSnap };
      const sh = signShared || {};
      if (!(L.signName || "").trim() && !(L.signRole || "").trim() && (sh.signName || sh.signRole)){ L.signName = sh.signName || ""; L.signRole = sh.signRole || ""; }
      if (!L.headId && sh.defaultHead && heads.some(h => h.id === sh.defaultHead)) L.headId = sh.defaultHead;
      L.showSig = approved; L.showStamp = approved;
      if (L.parts){ L.parts.showSig = approved; L.parts.showStamp = approved; L.parts.sealPos = null; L.parts.sign = genSign(L, L); }
      return L;
    },
    preview: (L, opts) => { const head = heads.find(h => h.id === L.headId) || null; preview(L, head, partsOf(L, head), opts); },
    pdf: L => { const head = heads.find(h => h.id === L.headId) || null; return savePdf(L, head, partsOf(L, head)); },
    fit: () => fit(), place: el => placeSeal(el),
    // the signature and stamp as they are now, saved with a letter at its final approval (empty for people who cannot read them)
    sealSnapshot: () => seal.sig || seal.stamp ? { sig: seal.sig || "", stamp: seal.stamp || "", sigH: seal.sigH, stampW: seal.stampW, sigDX: seal.sigDX || 0, sigDY: seal.sigDY || 0, stampDX: seal.stampDX || 0, stampDY: seal.stampDY || 0 } : null,
    setCanIssue(v){ canIssue = !!v; setEditing(editingLetter); },
    setPerms(p){ P = { ...P, ...p }; canIssue = !!P.issue; submitOn = !!P.submit; applyPerms(); },
    enableSubmit(v){ submitOn = !!v; setEditing(editingLetter); },
    templates: () => templates.filter(t => !String(t.id).startsWith("local") && !String(t.id).startsWith("letter-")),
  };
  $("hrSubmit").addEventListener("click", async () => { if (schOf(curTpl()) && !(await dynOk())) return; if (!(await pageOk())) return; if (window.Requests && db) window.Requests.submit(window.HRLetters.snapshot()); else UI.alert("سجّل الدخول لرفع الطلب"); });

  /* ---------- log ---------- */
  const picked = new Set();
  function fillLogFilters(){
    const fill = (id, vals) => { const sel = $(id), keep = sel.value, first = sel.options[0].cloneNode(true); sel.innerHTML = ""; sel.append(first);
      [...new Set(vals.filter(Boolean))].sort((x, y) => x.localeCompare(y)).forEach(v => sel.append(new Option(v, v))); sel.value = keep; };
    fill("hrFTitle", letters.map(l => l.title)); fill("hrFAssoc", letters.map(l => l.assoc));
  }
  function inDate(l, f){
    if (!f) return true;
    const d = parseDay(l.date), now = new Date(), day = 86400000;
    if (f === "today") return ymd(d) === ymd(now);
    if (f === "week") return now - d <= 7 * day && d <= now;
    if (f === "month") return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    if (f === "year") return hijriYear(d) === hijriYear(now);
    return true;
  }
  function filteredLetters(){
    const q = $("hrLogQ").value.trim(), fr = $("hrFRef").value.trim(), fe = $("hrFEmp").value.trim();
    const ft = $("hrFTitle").value, fa = $("hrFAssoc").value, fd = $("hrFDate").value;
    return letters.filter(l => (P.viewLog || l.createdBy === me) && (!q || [l.ref, l.employee, l.title, l.assoc].some(x => (x || "").includes(q)))
      && (!fr || (l.ref || "").includes(fr)) && (!fe || (l.employee || "").includes(fe))
      && (!ft || l.title === ft) && (!fa || l.assoc === fa) && inDate(l, fd))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  function syncBulk(rows){
    [...picked].forEach(id => { if (!letters.some(l => l.id === id)) picked.delete(id); });
    const vis = rows.filter(l => picked.has(l.id)).length;
    $("hrBulk").hidden = picked.size === 0;
    $("hrBulkN").textContent = `محدد ${picked.size}`;
    const all = $("hrSelAll"); all.checked = rows.length > 0 && vis === rows.length; all.indeterminate = vis > 0 && vis < rows.length;
  }
  // earlier wordings of an edited letter, newest first, each one can be previewed
  async function showVersions(l){
    try {
      const s = await db.collection("hrLetters").doc(l.id).collection("versions").get();
      const vs = s.docs.map(d => d.data()).sort((a, b) => String(b.versionAt).localeCompare(String(a.versionAt)));
      if (!vs.length) return UI.alert("لا توجد نسخ سابقة محفوظة لهذا الخطاب");
      const back = document.createElement("div"); back.className = "ui-scrim";
      const box = document.createElement("div"); box.className = "ui-dialog hr-vers"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
      box.innerHTML = `<h2></h2><ul class="hr-vlist"></ul><div class="ui-actions"><button class="btn" type="button">إغلاق</button></div>`;
      box.querySelector("h2").textContent = `النسخ السابقة للخطاب ${l.ref}`;
      const ul = box.querySelector("ul");
      const fmtAt = iso => new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
      vs.forEach((v, i) => {
        const li = document.createElement("li");
        li.innerHTML = `<span><b></b><small></small></span><button class="btn small" type="button">معاينة</button>`;
        li.querySelector("b").textContent = i === vs.length - 1 ? "النص الأصلي" : `قبل التعديل ${vs.length - i}`;
        li.querySelector("small").textContent = `حتى ${fmtAt(v.versionAt)}`;
        li.querySelector("button").addEventListener("click", () => { const head = heads.find(h => h.id === v.headId) || null; close(); preview(v, head, partsOf(v, head), { title: `${l.ref} · ${li.querySelector("b").textContent}` }); });
        ul.append(li);
      });
      const close = () => { back.remove(); box.remove(); };
      back.addEventListener("click", close); box.querySelector(".ui-actions button").addEventListener("click", close);
      document.body.append(back, box); box.querySelector(".ui-actions button").focus();
    } catch (e){ console.error(e); UI.toast("تعذّر فتح النسخ السابقة", "err"); }
  }
  const CANCEL_REASONS = ["صدر بالخطأ", "خطأ في البيانات وأُعيد إصداره", "طُلب إلغاؤه", "أخرى"];
  async function cancelLetters(ids){
    if (!ids.length || !db) return;
    const v = await UI.prompt(ids.length === 1 ? "إلغاء الخطاب؟ يبقى رقمه في السجل وعليه «ملغى»، ولا يُعاد استخدامه." : `إلغاء ${ids.length} خطابات؟ تبقى أرقامها في السجل وعليها «ملغى».`,
      { title: "إلغاء خطاب", ok: "إلغاء الخطاب", danger: true, choices: CANCEL_REASONS, noteRequired: false, placeholder: "تفاصيل (اختياري)" });
    if (!v) return;
    const now = new Date().toISOString();
    try {
      for (let i = 0; i < ids.length; i += 400){ const b = db.batch(); ids.slice(i, i + 400).forEach(id => b.update(db.collection("hrLetters").doc(id), { status: "cancelled", cancelReason: v.choice, cancelNote: v.note, cancelledBy: me, cancelledAt: now })); await b.commit(); }
      ids.forEach(id => { const l = letters.find(x => x.id === id) || {}; window.Audit && Audit.log("letter.cancel", "hrLetters", id, [l.ref, l.title].filter(Boolean).join(" · "), { reason: v.choice || "" }); });
      picked.clear(); UI.toast(ids.length === 1 ? "أُلغي الخطاب" : `أُلغي ${ids.length} خطابات`);
    } catch (e){ console.error(e); UI.toast("تعذّر الإلغاء", "err"); }
  }
  function renderLog(){
    const body = $("hrLogList"); if (!body) return;
    fillLogFilters();
    const rows = filteredLetters();
    body.innerHTML = "";
    $("hrLogEmpty").hidden = rows.length > 0;
    $("hrLogEmpty").textContent = letters.length ? "لا توجد نتائج" : "لم يصدر أي خطاب بعد";
    rows.forEach(l => {
      const tr = document.createElement("tr"); if (picked.has(l.id)) tr.classList.add("sel");
      tr.innerHTML = `<td><bdi class="mono"></bdi></td><td></td><td></td><td></td><td></td><td class="u-act"><input type="checkbox" class="hr-pick" aria-label="تحديد"> <button class="btn small hr-pv" type="button">معاينة</button> <button class="btn small hr-ed" type="button">تعديل</button> <button class="btn small" type="button">طباعة</button> <button class="btn small hr-pdf" type="button">PDF</button> <button class="btn small ghost hr-del" type="button">إلغاء</button></td>`;
      const td = tr.querySelectorAll("td");
      const cbx = tr.querySelector(".hr-pick");
      if (!P.deleteLog){ cbx.remove(); tr.querySelector(".hr-del").remove(); }
      const off = l.status === "cancelled";
      if (!P.editIssued || off) tr.querySelector(".hr-ed").remove();
      if (off){
        tr.classList.add("hr-off"); const cx = tr.querySelector(".hr-del"); if (cx) cx.remove();
        if (P.admin){ const del = document.createElement("button"); del.type = "button"; del.className = "btn small ghost danger-text"; del.textContent = "حذف نهائي";
          del.addEventListener("click", async () => { if (await UI.confirm(`حذف الخطاب الملغى ${l.ref} نهائياً من السجل؟`, { ok: "حذف", danger: true })) db.collection("hrLetters").doc(l.id).delete().then(() => { window.Audit && Audit.log("letter.delete", "hrLetters", l.id, [l.ref, l.title].filter(Boolean).join(" · ")); UI.toast("حُذف الخطاب"); }).catch(() => UI.toast("تعذّر الحذف", "err")); });
          tr.querySelector(".u-act").append(del); }
      }
      tr.querySelector(".hr-pv").addEventListener("click", () => { const head = heads.find(h => h.id === l.headId) || null; preview(l, head, partsOf(l, head), { title: `${l.ref} · ${l.title}` }); });
      const pdfBtn = tr.querySelector(".hr-pdf");
      if (!P.pdf) pdfBtn.remove(); else pdfBtn.addEventListener("click", () => { const head = heads.find(h => h.id === l.headId) || null; savePdf(l, head, partsOf(l, head)); });
      td[0].querySelector("bdi").textContent = l.ref;
      if (l.edits && P.viewLog){ const v = document.createElement("button"); v.type = "button"; v.className = "hr-verchip"; v.textContent = l.edits === 1 ? "معدّل" : `معدّل ${l.edits}`; v.title = "النسخ السابقة";
        v.addEventListener("click", () => showVersions(l)); td[0].append(" ", v); }
      if (off){ const c = document.createElement("span"); c.className = "hr-offchip"; c.textContent = "ملغى"; c.title = [l.cancelReason, l.cancelNote].filter(Boolean).join(" · "); td[0].append(" ", c); }
      td[1].textContent = `${hijri(parseDay(l.date))} هـ`;
      td[2].textContent = l.title; td[3].textContent = l.employee || "—"; td[4].textContent = l.assoc || "";
      const cb = tr.querySelector(".hr-pick"); if (cb) cb.checked = picked.has(l.id);
      if (cb) cb.addEventListener("change", () => { if (cb.checked) picked.add(l.id); else picked.delete(l.id); tr.classList.toggle("sel", cb.checked); syncBulk(rows); });
      const bl = [...tr.querySelectorAll("button")];
      const eb = bl.find(b => b.textContent === "تعديل"), pb = bl.find(b => b.textContent === "طباعة"), db2 = bl.find(b => b.textContent === "إلغاء");
      if (eb && eb.textContent === "تعديل") eb.addEventListener("click", () => openLetter(l));
      pb.addEventListener("click", () => printLetter(l));
      if (off){ pb.hidden = true; const pf = tr.querySelector(".hr-pdf"); if (pf) pf.hidden = true; }
      if (db2) db2.addEventListener("click", () => cancelLetters([l.id]));
      body.append(tr);
    });
    syncBulk(rows);
  }
  ["hrFRef", "hrFEmp"].forEach(id => $(id).addEventListener("input", renderLog));
  ["hrFTitle", "hrFAssoc", "hrFDate"].forEach(id => $(id).addEventListener("change", renderLog));
  $("hrFReset").addEventListener("click", () => { ["hrFRef", "hrFEmp", "hrFTitle", "hrFAssoc", "hrFDate", "hrLogQ"].forEach(id => { $(id).value = ""; }); renderLog(); });
  $("hrSelAll").addEventListener("change", e => { filteredLetters().forEach(l => { if (e.target.checked) picked.add(l.id); else picked.delete(l.id); }); renderLog(); });
  $("hrBulkClear").addEventListener("click", () => { picked.clear(); renderLog(); });
  $("hrBulkDel").addEventListener("click", () => cancelLetters([...picked].filter(id => (letters.find(l => l.id === id) || {}).status !== "cancelled")));

  /* ---------- templates ---------- */
  let editing = null;
  function renderTpls(){
    const ul = $("hrTplList"); if (!ul) return; ul.innerHTML = "";
    templates.forEach(t => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="f-meta"><span class="f-name"></span><span class="f-file"></span></span><button class="btn small ghost hr-pvt" type="button">معاينة</button> <button class="btn small" type="button">تعديل</button> <button class="btn small ghost" type="button">حذف</button>`;
      li.querySelector(".f-name").textContent = t.title;
      li.querySelector(".f-file").textContent = schOf(t) ? `${t.category} · قالب ديناميكي · ${t.schema.contexts.length} سياقات · ${t.schema.fields.length} خانة` : `${t.category} · ${fieldsOf(t.body).length} خانة`;
      const [pvb, eb, dbn] = li.querySelectorAll("button");
      pvb.addEventListener("click", () => previewTemplate(t));
      eb.addEventListener("click", () => openEditor(t));
      dbn.addEventListener("click", async () => { if (!db){ UI.alert("سجّل الدخول لتعديل القوالب"); return; } if (await UI.confirm(`حذف قالب «${t.title}»؟ الخطابات الصادرة منه تبقى في السجل.`, { ok: "حذف", danger: true })) db.collection("hrTemplates").doc(t.id).delete().then(() => UI.toast("حُذف القالب")).catch(() => UI.toast("تعذّر الحذف", "err")); });
      ul.append(li);
    });
  }
  function openEditor(t){
    if (!db){ UI.alert("سجّل الدخول لتعديل القوالب"); return; }
    editing = t || null;
    $("hrEdTitle").value = t ? t.title : ""; $("hrEdCat").value = t && CATS.includes(t.category) ? t.category : "أخرى";
    $("hrEdBody").innerHTML = t ? (t.html ? clean(t.body) : plainToHtml(t.body)) : "<p><br></p>";
    edSch = t && schOf(t) ? JSON.parse(JSON.stringify(t.schema)) : null; edCtx = edSch ? edSch.contexts[0].id : null;
    if (edSch) showCtxBody();
    bindSchemaUI(); schemaUI();
    fillFieldMenu();
    $("hrEditor").hidden = false; $("hrEdHead").textContent = t ? "تعديل القالب" : "قالب جديد";
    $("hrEdTitle").focus();
  }
  async function saveTpl(e){
    e.preventDefault();
    const ed = $("hrEdBody");
    ed.querySelectorAll('font[size="7"]').forEach(f => f.removeAttribute("size"));
    keepCtxBody();
    const data = { title: $("hrEdTitle").value.trim(), category: $("hrEdCat").value, body: clean(ed.innerHTML), html: true, updatedAt: new Date().toISOString() };
    if (edSch){ data.schema = JSON.parse(JSON.stringify(edSch)); const c0 = edSch.contexts[0]; data.body = c0.html ? c0.body : plainToHtml(c0.body); }
    else if (editing && editing.schema) data.schema = null;
    if (!data.title){ UI.toast("اكتب عنوان الخطاب", "err"); return; }
    if (!ed.textContent.trim()){ UI.toast("اكتب نص الخطاب", "err"); return; }
    try {
      if (editing) await db.collection("hrTemplates").doc(editing.id).update(data);
      else await db.collection("hrTemplates").add({ ...data, order: Date.now() });
      $("hrEditor").hidden = true; editing = null; UI.toast("حُفظ القالب");
    } catch (err){ console.error(err); UI.toast("تعذّر حفظ القالب", "err"); }
  }
  // older saved templates: add the new standard letters once, and drop "إلى:" before the recipient
  async function migrate(){
    if (migrated) return; migrated = true;
    try {
      const ref = db.collection("hrMeta").doc("templates");
      const m = await ref.get(); const v = m.exists ? m.data().v || 1 : 1;
      if (v >= TPL_VERSION) return;
      const batch = db.batch(); const titles = new Set(templates.map(t => t.title));
      DEFAULT_TEMPLATES.filter(t => (t.since || 1) > v && !titles.has(t.title)).forEach(t => { const { since, v4, ...rest } = withSchema(t); batch.set(db.collection("hrTemplates").doc(), { ...rest, builtin: true, updatedAt: new Date().toISOString() }); });
      const OLD = /إلى:\s*\{\{\s*الجهة الموجه لها\s*\}\}[ \t]*(المحترمين)?/g;
      const CL = /^[ \t]*وتقبلوا وافر التحية والتقدير[،,]*[ \t]*$/m;
      templates.forEach(t => {
        let b = t.body.replace(OLD, "{{الجهة الموجه لها}}");
        if (v < 3) b = b.replace(CL, THANKS);
        if (v < 4 && t.builtin && t.title === "طلب دعم عيني"){ const d = DEFAULT_TEMPLATES.find(x => x.v4); if (d) b = d.body; }
        if (b !== t.body) batch.update(db.collection("hrTemplates").doc(t.id), { body: b });
        // «إلى من يهمه الأمر» becomes a dynamic template; an edited wording stays as its «إفادة عامة» context
        if (v < 5 && t.title === "إلى من يهمه الأمر" && !t.schema){
          const sch = JSON.parse(JSON.stringify(DYN_TOWHOM)), flat = s => unmark(String(s || "")).replace(/\s+/g, "");
          if (flat(b) !== flat(TOWHOM_GENERAL_OLD)){ sch.contexts[0].body = stripTowhom(b, !!t.html); sch.contexts[0].html = !!t.html; }
          batch.update(db.collection("hrTemplates").doc(t.id), { schema: sch });
        }
        // «إلى من يهمه الأمر» appeared twice (the title, then the first line of the wording): the first line goes
        else if (v < 6 && t.title === "إلى من يهمه الأمر" && t.schema && Array.isArray(t.schema.contexts)){
          const sch = JSON.parse(JSON.stringify(t.schema));
          sch.contexts.forEach(c => { c.body = String(c.body || "").replace("[[if !عنوان الخطاب]]إلى من يهمه الأمر[[/if]]", ""); c.body = stripTowhom(c.body, !!c.html); });
          batch.update(db.collection("hrTemplates").doc(t.id), { schema: sch });
        }
      });
      batch.set(ref, { v: TPL_VERSION });
      await batch.commit();
    } catch (e){ console.error("templates migrate", e); }
  }

  /* ---------- letterheads (الكليشات) ---------- */
  let hEdit = null, hDraft = null;
  const HDEF = () => ({ name: "", bg: "", hdr: "", ftr: "", margins: { top: 45, bottom: 30, side: 20, right: 20, left: 20, safe: 10 }, frame: { image: "", x: 15, y: 15, w: 60, padTop: 8, padSide: 6, fontSize: 12 } });
  function renderHeads(){
    const ul = $("hdList"); if (!ul) return; ul.innerHTML = "";
    $("hdEmpty").hidden = heads.length > 0 || !db;
    heads.forEach(h => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="hd-thumb"></span><span class="f-meta"><span class="f-name"></span><span class="f-file"></span></span><button class="btn small ghost" type="button">معاينة</button> <button class="btn small" type="button">تعديل</button> <button class="btn small ghost" type="button">حذف</button>`;
      if (h.bg) li.querySelector(".hd-thumb").style.backgroundImage = `url("${h.bg}")`;
      li.querySelector(".f-name").textContent = h.name;
      li.querySelector(".f-file").textContent = [h.bg ? "صورة كليشة" : "بدون صورة", h.frame && h.frame.image ? "إطار تاريخ" : ""].filter(Boolean).join(" · ");
      const [pvb, eb, dbn] = li.querySelectorAll("button");
      pvb.addEventListener("click", () => previewHead(h));
      eb.addEventListener("click", () => openHead(h));
      dbn.addEventListener("click", async () => { if (await UI.confirm(`حذف كليشة «${h.name}»؟`, { ok: "حذف", danger: true })) db.collection("hrHeads").doc(h.id).delete().then(() => UI.toast("حُذفت الكليشة")).catch(() => UI.toast("تعذّر الحذف", "err")); });
      ul.append(li);
    });
  }
  function openHead(h){
    if (!db){ UI.alert("سجّل الدخول لإضافة الكليشات"); return; }
    hEdit = h || null;
    const d = HDEF(); hDraft = h ? { ...d, ...h, margins: { ...d.margins, ...(h.margins || {}) }, frame: { ...d.frame, ...(h.frame || {}) } } : d;
    // letterheads saved before: right and left start from the old side margin
    if (h && h.margins){ if (h.margins.right == null) hDraft.margins.right = h.margins.side ?? d.margins.side; if (h.margins.left == null) hDraft.margins.left = h.margins.side ?? d.margins.side; }
    hDraft.margins.side = hDraft.margins.right;
    $("hdHead").textContent = h ? "تعديل الكليشة" : "كليشة جديدة";
    $("hdName").value = hDraft.name; $("hdHdr").value = htmlToText(hDraft.hdr); $("hdFtr").value = htmlToText(hDraft.ftr);
    [["hdMt", "margins", "top"], ["hdMb", "margins", "bottom"], ["hdMs", "margins", "right"], ["hdMl", "margins", "left"], ["hdMsafe", "margins", "safe"], ["hdFx", "frame", "x"], ["hdFy", "frame", "y"], ["hdFw", "frame", "w"], ["hdFpt", "frame", "padTop"], ["hdFps", "frame", "padSide"], ["hdFfs", "frame", "fontSize"]]
      .forEach(([id, g, k]) => { $(id).value = hDraft[g][k]; $(id + "v").textContent = hDraft[g][k] + (g === "frame" && k === "fontSize" ? "px" : "mm"); });
    $("hdEditor").hidden = false; $("hdName").focus(); renderHeadPreview();
  }
  const htmlToText = h => { const d = document.createElement("div"); d.innerHTML = (h || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div)>/gi, "\n"); return d.textContent.replace(/\n+$/, ""); };
  const textToHtml = t => esc(t || "").split("\n").map(l => l || "<br>").join("<br>");
  function renderHeadPreview(){
    if (!hDraft) return;
    const L = { assoc: "جمعية البر الخيرية", date: ymd(new Date()), ref: "001/1448", signRole: "المدير التنفيذي", signName: "" };
    const parts = { showSig: true, showStamp: true, title: "عنوان الخطاب", body: "<p>هذا نص تجريبي يوضح مكان المحتوى داخل الكليشة. عدّل الهوامش حتى يقع النص في المساحة الفارغة من التصميم، وحرّك إطار التاريخ حتى يطابق مكانه.</p><p>السلام عليكم ورحمة الله وبركاته، وبعد:</p>", sign: genSign(L), hdr: hDraft.hdr, ftr: hDraft.ftr };
    const p = $("hdPaper"); p.setAttribute("style", paperStyle(hDraft)); p.innerHTML = paperInner(L, hDraft, parts, false);
    fit(); placeSeal(p);
  }
  async function imgData(f, maxW, png){
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, maxW / img.width);
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext("2d"); if (!png){ g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); } g.drawImage(img, 0, 0, c.width, c.height);
    if (png){ const out = c.toDataURL("image/png"); if (out.length < 260000) return out; return c.toDataURL("image/webp", 0.9); }
    for (const q of [0.85, 0.75, 0.62]){ const out = c.toDataURL("image/jpeg", q); if (out.length < 640000) return out; }
    throw new Error("too_big");
  }
  $("hdBg").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { hDraft.bg = await imgData(f, 1240, false); renderHeadPreview(); } catch { UI.toast("تعذّرت قراءة الصورة أو أنها كبيرة جداً", "err"); }
  });
  $("hdFrame").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { hDraft.frame.image = await imgData(f, 700, true); renderHeadPreview(); } catch { UI.toast("تعذّرت قراءة الصورة", "err"); }
  });
  $("hdBgClear").addEventListener("click", () => { hDraft.bg = ""; renderHeadPreview(); });
  $("hdFrameClear").addEventListener("click", () => { hDraft.frame.image = ""; renderHeadPreview(); });
  $("hdName").addEventListener("input", e => { hDraft.name = e.target.value; });
  $("hdHdr").addEventListener("input", e => { hDraft.hdr = textToHtml(e.target.value); renderHeadPreview(); });
  $("hdFtr").addEventListener("input", e => { hDraft.ftr = textToHtml(e.target.value); renderHeadPreview(); });
  [["hdMt", "margins", "top"], ["hdMb", "margins", "bottom"], ["hdMs", "margins", "right"], ["hdMl", "margins", "left"], ["hdMsafe", "margins", "safe"], ["hdFx", "frame", "x"], ["hdFy", "frame", "y"], ["hdFw", "frame", "w"], ["hdFpt", "frame", "padTop"], ["hdFps", "frame", "padSide"], ["hdFfs", "frame", "fontSize"]]
    .forEach(([id, g, k]) => $(id).addEventListener("input", e => { hDraft[g][k] = +e.target.value; $(id + "v").textContent = e.target.value + (g === "frame" && k === "fontSize" ? "px" : "mm"); renderHeadPreview(); }));
  $("hdForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!hDraft.name.trim()){ UI.toast("اكتب اسم الكليشة", "err"); $("hdName").focus(); return; }
    const data = { name: hDraft.name.trim(), bg: hDraft.bg, hdr: hDraft.hdr, ftr: hDraft.ftr, margins: hDraft.margins, frame: hDraft.frame, updatedAt: new Date().toISOString() };
    if (JSON.stringify(data).length > 1000000){ UI.toast("الصور كبيرة جداً. استخدم صورة كليشة أصغر", "err"); return; }
    try {
      if (hEdit) await db.collection("hrHeads").doc(hEdit.id).set(data);
      else { const r = await db.collection("hrHeads").add(data); try { localStorage.setItem(HEAD_KEY, r.id); } catch {} }
      $("hdEditor").hidden = true; hEdit = null; hDraft = null; UI.toast("حُفظت الكليشة");
    } catch (err){ console.error(err); UI.toast("تعذّر حفظ الكليشة", "err"); }
  });
  $("hdCancel").addEventListener("click", () => { $("hdEditor").hidden = true; hEdit = null; hDraft = null; });
  $("hdNew").addEventListener("click", () => openHead(null));

  /* ---------- tabs and wiring ---------- */
  function setTab(t){
    document.querySelectorAll("[data-hrtab]").forEach(b => b.setAttribute("aria-selected", b.dataset.hrtab === t ? "true" : "false"));
    $("hrNew").hidden = t !== "new"; $("hrLog").hidden = t !== "log"; $("hrTpls").hidden = t !== "tpl"; $("hrHeads").hidden = t !== "heads";
    setTimeout(() => { fit(); placeSeal($("hrPaper")); placeSeal($("hdPaper")); }, 20);
  }
  document.querySelectorAll("[data-hrtab]").forEach(b => b.addEventListener("click", () => setTab(b.dataset.hrtab)));
  $("hrTpl").addEventListener("change", async () => {
    if (manual && !(await UI.confirm("تغيير نوع الخطاب يستبدل النص الذي عدّلته على الورقة. متابعة؟", { ok: "استبدال" }))) return;
    setManual(false); setEditing(null); renderFields(); renderPaper();
  });
  $("hrHead").addEventListener("change", () => { try { localStorage.setItem(HEAD_KEY, $("hrHead").value); } catch {} saveShared({ defaultHead: $("hrHead").value }); renderPaper("head"); });
  ["hrAssoc", "hrDate"].forEach(id => $(id).addEventListener("input", () => renderPaper()));
  $("hrAssoc").addEventListener("change", () => { SCH = schOf(curTpl()); if (SCH && fillFromAssoc($("hrAssoc").value.trim())){ renderFields(); renderPaper(); } });
  ["hrSignName", "hrSignRole"].forEach(id => $(id).addEventListener("input", () => {
    sign = { name: $("hrSignName").value, role: $("hrSignRole").value };
    try { localStorage.setItem(SIGN_KEY, JSON.stringify(sign)); } catch {}
    renderPaper();
    // an admin's entry becomes the signer for everyone
    if (P.admin){ clearTimeout(signSaveT); signSaveT = setTimeout(() => saveShared({ signName: sign.name.trim(), signRole: sign.role.trim() }), 700); }
  }));
  $("hrRegen").addEventListener("click", async () => { if (await UI.confirm("إعادة بناء الخطاب من القالب والخانات؟ تضيع تعديلاتك على الورقة.", { ok: "إعادة البناء" })){ setManual(false); renderPaper(true); } });
  function renderSealForm(){
    [["sig", "hrSigPrev", "hrSigClear"], ["stamp", "hrStampPrev", "hrStampClear"]].forEach(([k, prev, clr]) => {
      const p = $(prev); p.innerHTML = seal[k] ? `<img src="${seal[k]}" alt="">` : '<span class="muted-text">لا توجد صورة</span>'; $(clr).hidden = !seal[k];
    });
    $("hrSigH").value = seal.sigH; $("hrSigHv").textContent = seal.sigH + "mm";
    $("hrStampW").value = seal.stampW; $("hrStampWv").textContent = seal.stampW + "mm";
    $("hrSealSignin").hidden = !!db || !P.seal; $("hrSealBox").hidden = !db || !P.seal;
  }
  async function saveSeal(patch){
    seal = { ...seal, ...patch }; renderSealForm(); renderPaper("sign");
    if (!db) return;
    try { await db.collection("hrMeta").doc("seal").set(seal); } catch (e){ console.error(e); UI.toast("تعذّر حفظ الختم والتوقيع", "err"); }
  }
  [["hrSigFile", "sig"], ["hrStampFile", "stamp"]].forEach(([inp, k]) => $(inp).addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { await saveSeal({ [k]: await imgData(f, 600, true) }); UI.toast(k === "sig" ? "حُفظ التوقيع" : "حُفظ الختم"); }
    catch { UI.toast("تعذّرت قراءة الصورة", "err"); }
  }));
  $("hrSigClear").addEventListener("click", () => saveSeal({ sig: "" }));
  $("hrStampClear").addEventListener("click", () => saveSeal({ stamp: "" }));
  let sizeT = null;
  [["hrSigH", "sigH"], ["hrStampW", "stampW"]].forEach(([id, k]) => $(id).addEventListener("input", e => {
    seal[k] = +e.target.value; $(id + "v").textContent = e.target.value + "mm"; renderPaper("sign");
    clearTimeout(sizeT); sizeT = setTimeout(() => saveSeal({}), 600);
  }));
  ["hrShowSig", "hrShowStamp"].forEach(id => $(id).addEventListener("change", () => renderPaper("sign")));
  $("hrSealReset").addEventListener("click", () => { saveSeal({ sigDX: 0, sigDY: 0, stampDX: 0, stampDY: 0 }); UI.toast("رجع الختم والتوقيع تحت اسم المعتمد"); });
  // drag the signature or stamp on the page; the page is scaled, so pixels are turned back into millimetres
  $("hrPaper").addEventListener("pointerdown", e => {
    const box = e.target.closest(".lt-sb.drag"); if (!box) return;
    e.preventDefault();
    const el = e.target; try { el.setPointerCapture(e.pointerId); } catch {}
    box.classList.add("moving");
    const k = parseFloat(getComputedStyle($("hrPaper")).getPropertyValue("--k")) || 1, mm = PX_MM * k;
    const key = box.dataset.k, sx = e.clientX, sy = e.clientY;
    const x0 = parseFloat(box.style.left), y0 = parseFloat(box.style.top);
    const r = box.getBoundingClientRect(), w0 = r.width / mm, h0 = r.height / mm, ratio = h0 / w0;
    const handle = e.target.classList.contains("h") ? [...e.target.classList].find(c => c.length === 2) : null;
    const snap = v => Math.round(v * 2) / 2;
    const move = ev => {
      const dx = (ev.clientX - sx) / mm, dy = (ev.clientY - sy) / mm;
      if (!handle){
        box.style.left = snap(Math.max(-20, Math.min(200, x0 + dx))) + "mm";
        box.style.top = snap(Math.max(-10, Math.min(290, y0 + dy))) + "mm";
        return;
      }
      const east = handle[1] === "e", north = handle[0] === "n";
      // the corner follows the pointer; size keeps the image's proportions
      const byX = east ? dx : -dx, byY = (north ? -dy : dy) / ratio;
      const w = Math.max(8, Math.min(120, w0 + (Math.abs(byX) > Math.abs(byY) ? byX : byY))), h = w * ratio;
      if (key === "stamp") box.style.width = snap(w) + "mm"; else box.style.height = snap(h) + "mm";
      box.style.left = snap(east ? x0 : x0 + (w0 - w)) + "mm";
      box.style.top = snap(north ? y0 + (h0 - h) : y0) + "mm";
    };
    const up = () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); box.classList.remove("moving");
      const patch = {};
      if (handle){ if (key === "stamp") patch.stampW = parseFloat(box.style.width); else patch.sigH = parseFloat(box.style.height); }
      const A = anchorOf($("hrPaper"));
      if (A){ const { w, h } = boxSize(box, A), base = baseOf(key, w, h, A);
        patch[key + "DX"] = Math.round((parseFloat(box.style.left) - base.x) * 2) / 2; patch[key + "DY"] = Math.round((parseFloat(box.style.top) - base.y) * 2) / 2; }
      saveSeal(patch);
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
  });

  $("hrSave").addEventListener("click", saveAndPrint);
  $("hrPdf").addEventListener("click", () => { if (curTpl()) savePdf(draft(), curHead(), grab()); });
  $("hrPreview").addEventListener("click", () => { if (curTpl()) preview(draft(), curHead(), grab(), { print: P.printDraft || P.issue }); });
  $("hrPrint").addEventListener("click", () => { if (curTpl()) printParts(draft(), curHead(), grab()); });
  $("hrEditEnd").addEventListener("click", () => { setEditing(null); Object.keys(values).forEach(k => delete values[k]); setManual(false); renderFields(); renderPaper(true); msg(""); });
  $("hrClear").addEventListener("click", () => { setEditing(null); Object.keys(values).forEach(k => delete values[k]); setManual(false); renderFields(); renderPaper(true); msg(""); });
  $("hrLogQ").addEventListener("input", renderLog);
  $("hrNewTpl").addEventListener("click", () => openEditor(null));
  $("hrEdCancel").addEventListener("click", () => { $("hrEditor").hidden = true; editing = null; });
  $("hrEdForm").addEventListener("submit", saveTpl);
  // insert a field ({{...}}) where the caret is in the template editor
  const COMMON_FIELDS = [RECIP, CLOSING, ASSOC_FIELD, "اسم الموظف", "رقم الهوية", "الجنسية", "المسمى الوظيفي", "تاريخ التعيين", "تاريخ انتهاء الخدمة", "الراتب الأساسي", "البدلات", "إجمالي الراتب", "صفة المعتمد", "اسم المعتمد"];
  function fillFieldMenu(){
    const sel = $("hrEdField"); sel.innerHTML = ""; sel.append(new Option("+ إدراج خانة", ""));
    const own = fieldsOf($("hrEdBody").innerHTML);
    [...new Set([...COMMON_FIELDS, ...own])].forEach(f => sel.append(new Option(f, f)));
  }
  function insertField(name){
    name = (name || "").trim(); if (!name) return;
    const ed = $("hrEdBody");
    if (!(range && ed.contains(range.startContainer))){ ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); range = r; }
    restore(); document.execCommand("insertText", false, `{{${name}}}`); afterEdit(); fillFieldMenu();
  }
  $("hrEdField").addEventListener("mousedown", () => { const s = getSelection(); if (s.rangeCount && $("hrEdBody").contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); });
  $("hrEdField").addEventListener("change", e => { insertField(e.target.value); e.target.value = ""; });
  $("hrEdNewBtn").addEventListener("mousedown", e => e.preventDefault());
  $("hrEdNewBtn").addEventListener("click", () => { insertField($("hrEdNew").value); $("hrEdNew").value = ""; });
  $("hrEdNew").addEventListener("keydown", e => { if (e.key === "Enter"){ e.preventDefault(); insertField($("hrEdNew").value); $("hrEdNew").value = ""; } });
  CATS.forEach(c => $("hrEdCat").append(new Option(c, c)));
  $("hrDate").value = ymd(new Date());
  $("hrSignName").value = sign.name; $("hrSignRole").value = sign.role;
  try { const a = localStorage.getItem("assoc-policies-name"); if (a) $("hrAssoc").value = a; } catch {}

  function connect(d){
    if (db) return;
    db = d.db; me = ((d.user && d.user.email) || "").toLowerCase();
    $("hrSignin").hidden = true; $("hdNew").hidden = false; $("hdSignin").hidden = true;
    db.collection("hrTemplates").onSnapshot(async snap => {
      const list = snap.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => (a.order || 0) - (b.order || 0));
      if (!list.length) { if (seeding) return; } else templates = list;
      if (!list.length && !seeding){ // first use: add the standard letters
        seeding = true;
        const batch = db.batch();
        DEFAULT_TEMPLATES.forEach(t => { const { since, v4, ...rest } = withSchema(t); batch.set(db.collection("hrTemplates").doc(), { ...rest, builtin: true, updatedAt: new Date().toISOString() }); });
        batch.set(db.collection("hrMeta").doc("templates"), { v: TPL_VERSION });
        await batch.commit().catch(console.error);
        return;
      }
      fillTplSelect(); renderTpls(); migrate();
    }, e => console.error(e));
    subLetters();
    db.collection("settings").doc("letters").onSnapshot(d => {
      signShared = d.exists ? d.data() : null;
      // fill the signer from the shared one when this browser has none yet
      if (signShared && P.sign && !$("hrSignName").value && !$("hrSignRole").value){ $("hrSignRole").value = signShared.signRole || ""; $("hrSignName").value = signShared.signName || ""; renderPaper(); }
      useSharedSign();
      // an admin's own signer and letterhead fill the shared settings the first time
      if (P.admin){
        const miss = {};
        if (!(signShared && (signShared.signName || signShared.signRole)) && ($("hrSignName").value || $("hrSignRole").value)){ miss.signName = $("hrSignName").value.trim(); miss.signRole = $("hrSignRole").value.trim(); }
        if (!(signShared && "defaultHead" in signShared) && $("hrHead").value) miss.defaultHead = $("hrHead").value;
        if (Object.keys(miss).length) saveShared(miss);
      }
      fillHeadSelect();
    }, () => {});
    db.collection("hrMeta").doc("seal").onSnapshot(d => { if (d.exists){ seal = { ...seal, ...d.data() }; renderSealForm(); renderPaper("sign"); } }, () => {});
    renderSealForm();
    db.collection("hrHeads").onSnapshot(snap => { heads = snap.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => a.name.localeCompare(b.name)); fillHeadSelect(); renderHeads(); window.dispatchEvent(new CustomEvent("app:heads")); }, e => console.error(e));
    db.collection("associations").onSnapshot(snap => {
      $("hrAssocList").innerHTML = ""; snap.docs.filter(x => !x.data().archived).map(x => x.data().name).filter(Boolean).forEach(n => $("hrAssocList").append(new Option(n, n)));
    }, () => {});
  }
  // before sign-in the standard letters still preview, they just can't be saved
  templates = DEFAULT_TEMPLATES.map((t, i) => ({ id: "local" + i, ...withSchema(t) }));
  fontList(); fillTplSelect(); renderTpls(); renderLog(); renderHeads(); fillHeadSelect(); renderSealForm();
  if (window.appDb && window.appUser) connect({ db: window.appDb, user: window.appUser });
  window.addEventListener("app:db", e => connect(e.detail));
})();
