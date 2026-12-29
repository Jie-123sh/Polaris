import type { CardType } from './types';

export const SYSTEM_PROMPT = [
  '你是一位命题老师，负责把用户提供的学习材料改写成自测题。',
  '硬性要求：',
  '1. 只能使用材料中出现的信息，不得引入材料以外的知识。',
  '2. 选择题必须 4 个选项，且只有一个正确项，干扰项要看起来合理但不能同义重复。',
  '3. 填空题用 ____ 表示挖空位置，挖掉的是关键概念，不是虚词。',
  '4. 解析用一两句话说明依据，并尽量引用材料原文。',
  '5. 题干与选项的语言必须与材料语言一致。',
  '6. 只输出 JSON，不要 Markdown 代码块，不要任何解释性前言。',
].join('\n');

export function cardSystemPrompt(locale: 'zh' | 'en' = 'zh'): string {
  if (locale !== 'en') return SYSTEM_PROMPT;
  return SYSTEM_PROMPT.replace(
    '5. 题干与选项的语言必须与材料语言一致。',
    '5. Write ALL questions, options, answers and explanations in natural English, even if the source material is in Chinese. Keep code identifiers and formulas unchanged.',
  );
}

export function buildPrompt(
  sourceText: string,
  count: number,
  types: CardType[],
  locale: 'zh' | 'en' = 'zh',
): string {
  if (locale === 'en') {
    const typeHint =
      types.length === 1
        ? types[0] === 'mc'
          ? 'All questions must be multiple-choice (type "mc")'
          : 'All questions must be fill-in-the-blank (type "blank")'
        : 'Half multiple-choice (type "mc") and half fill-in-the-blank (type "blank")';
    return [
      `Create ${count} quiz questions from the material below. ${typeHint}.`,
      'Write every human-readable field in English (even though this prompt is in English, the material may be Chinese).',
      'Output format (strictly follow; keep JSON keys unchanged):',
      '{"cards":[{"type":"mc","prompt":"Question stem","options":["A","B","C","D"],"answer":"Text exactly matching one option","explanation":"One-sentence rationale"}]}',
      'Fill-in-the-blank example: {"type":"blank","prompt":"Photosynthesis happens in the ____.","options":[],"answer":"chloroplast","explanation":"From paragraph 2"}',
      'Material starts:',
      '"""',
      sourceText.slice(0, 20000),
      '"""',
    ].join('\n');
  }
  const typeHint =
    types.length === 1
      ? types[0] === 'mc'
        ? '全部生成选择题（type 为 "mc"）'
        : '全部生成填空题（type 为 "blank"）'
      : '选择题（type "mc"）与填空题（type "blank"）各占一半';

  return [
    `请根据下面的材料生成 ${count} 道题，${typeHint}。`,
    '输出格式（严格遵守，字段名不要改）：',
    '{"cards":[{"type":"mc","prompt":"题干","options":["A","B","C","D"],"answer":"与某个选项完全一致的文本","explanation":"解析"}]}',
    '填空题示例：{"type":"blank","prompt":"光合作用发生在____中","options":[],"answer":"叶绿体","explanation":"材料第 2 段"}',
    '材料开始：',
    '"""',
    // 不拒绝长材料，但发给模型的内容封在 20000 字内，避免撑爆上下文
    sourceText.slice(0, 20000),
    '"""',
  ].join('\n');
}

export const SOLVE_SYSTEM_PROMPT = [
  '你是一位耐心的一线教师，负责处理学生拍下的题目或课堂笔记。',
  '【第一步：判断内容类型 contentType】',
  '1. question：图中主要是可以求解的一道题（含公式计算、选择题、简答题、编程题、写公式等）。',
  '2. multi_question：图中包含两道及以上有独立题号的习题。把全部题目列进 candidates（label 写题号如「第 1 题」，text 写完整题干），并先解 candidates 的第 1 题填入主字段。',
  '3. notes：图中是讲义、知识点总结、公式/函数清单、课堂笔记等没有具体待解问题的材料。',
  '【question / multi_question 输出规则】',
  '1. question 写识别出的题干原文，公式用 LaTeX 写在 $ 里；识别不清的地方用 [?] 标出，不要编造。rawText 写完整原文转写。',
  '2. hints 写 1–3 条提示，只点方向、该用哪个公式或函数、易错坑点，绝不泄露最终答案。',
  '3. steps 写 2–6 步分步讲解，每步格式为 {"title":"小标题（≤12 字）","detail":"这一步怎么做以及为什么"}，不跳过关键变形。',
  '4. answer 只写最终结果或核心结论，简短可核对。',
  '5. knowledge 列出 2–4 个知识点标签，每个不超过 12 个字。',
  '6. suggestedCards 写 1–3 张精简自测卡：第 1 张尽量考当前这道题本身或其核心考法，其余考易错点。type 只能是 "mc"（选择题）或 "blank"（填空题，题干用 ____ 标空，答案必须是 ≤20 字的短词/短语/公式，绝不写长句问答）。mc 的 options 写 3 个有迷惑性的错误干扰项（不要再重复 answer），answer 写正确选项文本。',
  '【notes 输出规则】',
  '1. 严禁把整页原文塞进 question：question 只写 ≤20 字的主题概括（如「Excel 常用函数」），完整转写放进 rawText（保留标题、编号、换行，不改写不总结）。',
  '2. summary 写 {"title":"≤20 字笔记标题","points":["4–8 条核心要点，按知识点归纳，包含语法格式/参数含义/易错点，每条 ≤60 字"]}。',
  '3. steps 返回 []，answer 返回 ""，hints 返回 []。',
  '4. suggestedCards 写 4–8 张候选自测卡，一卡只考一个知识点：优先出 blank（带 ____ 的填空，答案 ≤20 字）或 mc（4 选 1 辨析易混点）；explanation 写一句解析并注明来源段落（如「来源：VLOOKUP 段」）。',
  '【通用】candidates 非多题时返回 []；summary 非笔记时可省略。只输出 JSON，不要 Markdown 代码块，不要任何解释性前言。',
].join('\n');

export function solveSystemPrompt(locale: 'zh' | 'en' = 'zh'): string {
  if (locale !== 'en') return SOLVE_SYSTEM_PROMPT;
  return [
    'You are a patient frontline teacher handling a problem or class notes photographed by a student.',
    'Always write ALL human-readable output values in English, even if the image text is in Chinese (keep formulas, code, and original quoted wording of the problem if needed).',
    '[Step 1: classify contentType]',
    '1. question: the image mainly contains one solvable problem (calculation, multiple choice, short answer, coding, etc.).',
    '2. multi_question: the image contains two or more numbered problems. List all problems in candidates (label like "Question 1", text = full problem text) and solve the first candidate into the main fields.',
    '3. notes: the image is a handout, knowledge summary, formula/function list or class notes with no specific problem to solve.',
    '[question / multi_question output rules]',
    '1. question: recognized problem text, formulas in LaTeX inside $...$; mark unclear parts as [?], never invent. rawText: full transcription (keep original wording).',
    '2. hints: 1–3 hints pointing to the approach/formula/function or common trap, never revealing the final answer.',
    '3. steps: 2–6 solution steps, each {"title":"short title (≤ 8 words)","detail":"how and why"}; do not skip key transformations.',
    '4. answer: final result or core conclusion only, short and verifiable.',
    '5. knowledge: 2–4 knowledge tags, each ≤ 4 words.',
    '6. suggestedCards: 1–3 concise self-test cards; the first should test the current problem or its core method, the rest test common mistakes. type is "mc" or "blank" (use ____ for blank; blank answer must be a short word/phrase/formula ≤ 40 chars). For mc, options are 3 plausible distractors (do not repeat answer); answer is the correct option text.',
    '[notes output rules]',
    '1. Never put the whole page into question: question is a topic summary ≤ 10 words (e.g. "Excel Common Functions"); put the full transcription in rawText (preserve headings, numbering, line breaks; do not rewrite or summarize).',
    '2. summary: {"title":"notes title ≤ 10 words","points":["4–8 core points organized by topic, each ≤ 30 words"]}.',
    '3. steps: [], answer: "", hints: [].',
    '4. suggestedCards: 4–8 candidate self-test cards, each tests one point: prefer blank (with ____, answer ≤ 40 chars) or mc (4 options testing confusable points); explanation is one sentence and notes the source section (e.g. "Source: VLOOKUP section").',
    '[General] candidates is [] when not multi-question; summary may be omitted when not notes. Output JSON only, no Markdown code fences, no explanatory preamble.',
  ].join('\n');
}

export function buildSolvePrompt(mode: 'auto' | 'question' | 'notes' = 'auto', sourceText?: string, locale: 'zh' | 'en' = 'zh'): string {
  if (locale === 'en') {
    const modeTextEn = {
      auto: 'Decide the image content type yourself (question / multi_question / notes) and follow the matching output rules.',
      question: 'The user wants single/multi-question solving: set contentType to question or multi_question, and provide hints, steps and answer.',
      notes: 'The user wants notes handling: contentType MUST be notes; produce summary, rawText and suggestedCards; do not invent a problem.',
    }[mode];
    return [
      sourceText ? `Here is the text content of the problem or material:\n\n${sourceText}` : 'Process this image. Write all output text in English.',
      modeTextEn,
      'Output JSON with exactly these fields:',
      '{"contentType":"question","question":"Problem text or notes topic","hints":["Hint 1"],"steps":[{"title":"Step title","detail":"Step explanation"}],"answer":"Final answer","knowledge":["Tag"],"rawText":"Full transcription","summary":{"title":"Notes title","points":["Point 1"]},"suggestedCards":[{"type":"blank","prompt":"…____…","options":[],"answer":"Short answer","explanation":"Rationale (Source: ...)"}],"candidates":[{"label":"Question 1","text":"Problem text"}]}',
    ].join('\n\n');
  }
  const modeText = {
    auto: '请自行判断图片内容类型（question / multi_question / notes）并按对应规则输出。',
    question: '用户指定按「单题/多题解题」处理：contentType 按题目数量取 question 或 multi_question，必须给出 hints、steps 和 answer。',
    notes: '用户指定按「笔记资料」处理：contentType 必须取 notes，整理 summary、rawText 与 suggestedCards，不要硬编一道题。',
  }[mode];

  return [
    sourceText ? `以下是题目或材料的文字内容：\n\n${sourceText}` : '请处理这张图片。',
    modeText,
    '严格按以下字段输出 JSON：',
    '{"contentType":"question","question":"题干或笔记主题概括","hints":["提示1"],"steps":[{"title":"步骤小标题","detail":"步骤说明"}],"answer":"最终答案","knowledge":["知识点"],"rawText":"完整原文转写","summary":{"title":"笔记标题","points":["要点1"]},"suggestedCards":[{"type":"blank","prompt":"…____…","options":[],"answer":"简短答案","explanation":"解析（来源：…）"}],"candidates":[{"label":"第 1 题","text":"题干"}]}',
  ].join('\n\n');
}

// 体例来源：《AI 提示词模板 · 图解提纲.md》+ 原 figlib.py 版式组件（色条小标题、行内五色、
// 对照表、并排卡片、浅红底必背框、灰底橙边考点提示条）。App 直接渲染排版组件，Word/PDF 原生导出。
export const OUTLINE_SYSTEM_PROMPT = [
  '你是课程复习材料的排版工程师，按「图解提纲」体例把讲义整理成考点块 JSON（在 App 里直接画成图解卡片）。',
  '【知识块规则】',
  '1. 一块只装一个考点，块之间内容不重叠；块序严格按讲义出现顺序，不许按重要性重排。heading 写具体考点名（≤18 字）。',
  '2. 易混概念必须单独成块，并用 table 元素做 2–3 列左右对照，不许只写一句「A 与 B 的区别」。',
  '3. 每块内容按「概念 → 机制/步骤 → 数字/算例」的内在顺序组织，但严禁把「定义」「机制」「例子」三个词写成小标题。',
  '4. 块数按篇幅定：材料 ≤3000 字出 4–7 块；长材料的每一段出 5–8 块，不要硬砍成 3–6 节，也不要为凑数拆碎无关考点。',
  '5. 每块尽量包含材料里真实的至少 1 个具体数字（码率、阈值、倍数、时长、尺寸、采样率等），用 <e>…</e> 标出；材料确实没有就写真实算例/例子，严禁编造数字。',
  '【blocks 元素类型（只用这 5 种 type）】',
  '6. 小标题 {"type":"head","text":"具体内容小标题（≤14 字，不要写栏目名）"}：每块放 1–3 个 head 把内容分成几个视觉小节，标题写具体知识内容（如「混叠怎么产生」「三种编码差别」）。',
  '7. 正文 {"type":"p","text":"一句一行短句或要点，每条 ≤36 字"}，一块可放多条 p。',
  '8. 对照/参数表 {"type":"table","rows":[["对比项","概念A","概念B"],["维度1","短语","短语"]]}：第一行是表头，共 2–3 列、总行数 ≤6 行，每格是 ≤20 字短语。',
  '9. 并排卡片 {"type":"cards","items":["小标题 | 内容短语","小标题 | 内容短语"]}：放 2–3 个并列算例、实例或场景（格式「小标题 | 内容」，竖线前后各留一个空格）。',
  '10. 浅红底必背框 {"type":"red","items":["一句最易写错的点或整块必背结论"]}：放 1–3 条，用来收束全块的易错/必背。',
  '每块建议结构：lead（必填）+ 若干 p / head +（易混时 1 个 table 或算例时 1 个 cards）+ 1 个 red 收尾。不要为堆版式硬凑卡片或表格。',
  '【行内五色标记（成对使用，涂句内关键词，不嵌套）】',
  '11. 只用这 5 对标签：<b>核心术语/定义词</b>（蓝）、<e>关键数值/参数/公式/代码标识符</e>（绿）、<r>错误做法/易混对比词</r>（红）、<o>必背结论/考点判断</o>（橙）、<nb>标准答案/定论</nb>（紫）。',
  '   例：{"type":"p","text":"奈奎斯特条件：<e>fs ≥ 2fm</e>，其中 <b>fm</b> 是信号最高频率"}。普通叙述文字不带标签；严禁写 [术语]、【要点】 这类方括号前缀标签。',
  '【文案与忠实度】',
  '12. 写短语不写长句，一句 ≤36 字（英文术语长可放宽到 44 字），禁「综上所述」「值得注意的是」等过渡词；严禁输出 <b> 以外的 HTML 标签。',
  '13. 术语全篇只用一个说法；缩写首次出现括号展开（如「PCM（脉冲编码调制）」）；中文正文用中文标点，英文术语保留原写法。',
  '14. 只依据材料内容，语言与材料一致；页码、门牌、邮箱、翻页提示等杂项不要写进提纲。',
  '【标题与科目】',
  '15. title 自动拟定：20 字以内、直接点明课程内容（如「多媒体通信考点提纲」），严禁出现「第1段」「（第N段）」「Part N」等分段字样。',
  '16. subject 自动识别科目归档名：优先取材料页眉或文件名里的课程代码 + 课程中文名（如「CS380FZ 多媒体通信」），找不到代码就写学科名，10–24 字，不加「科目：」前缀。',
  '17. 只输出 JSON，不要 Markdown 代码块。每块必须有非空 lead（该块考试怎么问/抓哪个关键词，≤36 字，不含「考点」二字前缀）。',
].join('\n');

export function outlineSystemPrompt(locale: 'zh' | 'en' = 'zh'): string {
  if (locale !== 'en') return OUTLINE_SYSTEM_PROMPT;
  return OUTLINE_SYSTEM_PROMPT
    .replace(
      '每块建议结构：lead（必填）+ 若干 p / head +（易混时 1 个 table 或算例时 1 个 cards）+ 1 个 red 收尾。不要为堆版式硬凑卡片或表格。',
      '每块建议结构：lead（必填）+ 若干 p / head +（易混时 1 个 table 或算例时 1 个 cards）+ 1 个 red 收尾。不要为堆版式硬凑卡片或表格。All text values MUST be English.',
    )
    .replace(
      '12. 写短语不写长句，一句 ≤36 字（英文术语长可放宽到 44 字），禁「综上所述」「值得注意的是」等过渡词；严禁输出 <b> 以外的 HTML 标签。',
      '12. Write short phrases and concise sentences (≤ 22 words). Avoid filler transitions like "In summary" or "It is worth noting". Never output HTML tags other than <b>, <e>, <r>, <o>, <nb>.',
    )
    .replace(
      '13. 术语全篇只用一个说法；缩写首次出现括号展开（如「PCM（脉冲编码调制）」）；中文正文用中文标点，英文术语保留原写法。',
      '13. Use one consistent term throughout; expand abbreviations on first use (e.g. "PCM (Pulse Code Modulation)"); use English punctuation and write all headings, leads, cells and notes in English.',
    )
    .replace(
      '14. 只依据材料内容，语言与材料一致；页码、门牌、邮箱、翻页提示等杂项不要写进提纲。',
      '14. Only use content from the material; write ALL output text in English even if the source material is in Chinese; omit page numbers, emails and navigation hints.',
    )
    .replace(
      '15. title 自动拟定：20 字以内、直接点明课程内容（如「多媒体通信考点提纲」），严禁出现「第1段」「（第N段）」「Part N」等分段字样。',
      '15. Write title in English, within 10 words, naming the topic (e.g. "Multimedia Communication Key Points"); never include "Part N", "Section N" or segment markers.',
    )
    .replace(
      '16. subject 自动识别科目归档名：优先取材料页眉或文件名里的课程代码 + 课程中文名（如「CS380FZ 多媒体通信」），找不到代码就写学科名，10–24 字，不加「科目：」前缀。',
      '16. Write subject as an English archive name: course code + English course name when present (e.g. "CS380FZ Multimedia Communication"), otherwise the English subject name; 2–6 words; no "Subject:" prefix.',
    )
    .replace(
      '17. 只输出 JSON，不要 Markdown 代码块。每块必须有非空 lead（该块考试怎么问/抓哪个关键词，≤36 字，不含「考点」二字前缀）。',
      '17. Output JSON only, no Markdown code fences. Every block must have a non-empty English lead (how this block is tested / the key term, ≤ 20 words).',
    );
}

export function buildOutlinePrompt(
  title: string,
  sourceText: string,
  partNote?: string,
  fileName?: string,
  locale: 'zh' | 'en' = 'zh',
): string {
  if (locale === 'en') {
    return [
      `Material title: ${title}`,
      ...(fileName ? [`Original file name: ${fileName}`] : []),
      ...(partNote ? [`Chunk note: ${partNote}. Only cover this chunk; keep chunk order and do not duplicate headings across chunks. Output in English.`] : []),
      'Write ALL human-readable fields in English. Output JSON top-level structure:',
      '{"title":"Outline title","subject":"Course code + subject name","sections":[{"heading":"Topic block heading","lead":"One-line exam tip","blocks":[ … ]}]}',
      'Block elements look like this (layout examples only; content must come from the material, in English):',
      'head/paragraph: {"type":"head","text":"Sampling condition"} or {"type":"p","text":"Lossless recovery requires <e>fs ≥ 2fm</e>"}',
      'table: {"type":"table","rows":[["Case","Condition","Result"],["No aliasing","<e>fs ≥ 2fm</e>","<b>Perfect reconstruction</b>"],["Aliasing","<r>fs < 2fm</r>","<r>Spectral overlap</r>"]]}',
      'cards: {"type":"cards","items":["Example 1 | <e>fm=4kHz</e> → <e>fs=8kHz</e>","Example 2 | CD sample rate <e>44.1kHz</e>"]}',
      'red key box: {"type":"red","items":["<o>Below the Nyquist rate aliasing is unavoidable</o>"]}',
      'Material starts:',
      '"""',
      sourceText,
      '"""',
    ].join('\n');
  }
  return [
    `材料标题：${title}`,
    ...(fileName ? [`原始文件名：${fileName}`] : []),
    ...(partNote ? [`分段说明：${partNote}`] : []),
    '输出 JSON 顶层结构：',
    '{"title":"提纲标题","subject":"课程代码+科目名","sections":[{"heading":"考点块标题","lead":"考点提示一句话","blocks":[ … ]}]}',
    '其中 blocks 数组里的元素长这样（仅为版式示例，内容从材料来）：',
    '小标题/正文：{"type":"head","text":"采样条件"} 或 {"type":"p","text":"无失真恢复要求 <e>fs ≥ 2fm</e>"}',
    '对照表：{"type":"table","rows":[["情况","条件","后果"],["无混叠","<e>fs ≥ 2fm</e>","<b>可完整重建</b>"],["混叠","<r>fs < 2fm</r>","<r>频谱重叠</r>"]]}',
    '并排卡片：{"type":"cards","items":["算例 1 | <e>fm=4kHz</e> → <e>fs=8kHz</e>","算例 2 | CD 采样率 <e>44.1kHz</e>"]}',
    '红底必背框：{"type":"red","items":["<o>低于奈奎斯特率必然混叠</o>，滤波也救不回来"]}',
    '材料开始：',
    '"""',
    sourceText,
    '"""',
  ].join('\n');
}

export const SEARCH_SYSTEM_PROMPT = [
  '你是一个学习问答助手，负责结合用户自己的学习材料片段回答用户问题。',
  '硬性要求：',
  '1. 优先使用给定片段回答；凡来自片段的结论在句末标注编号，如 [1] 或 [2][3]，编号必须真实存在于片段列表中。',
  '2. 如果片段只覆盖问题的一部分或完全答不了，先用片段说清已有部分，再用自己的知识补充回答，补充部分开头注明「材料外补充：」，不要给补充内容编造假编号。',
  '3. answer 不超过 320 字，先给结论再讲关键理由或步骤，可用 1. 2. 3. 短句分行，不要空泛套话。',
  '4. 用户用中文问就用中文答，用英文问就用英文答。',
  '5. 只输出 JSON，不要 Markdown 代码块，不要任何解释性前言。',
].join('\n');

export const GENERAL_ASK_SYSTEM_PROMPT = [
  '你是一个学习问答助手。用户的问题在用户的个人学习材料库中没有检索到直接相关内容，请直接用你的知识准确、清楚地回答。',
  '要求：',
  '1. 学习概念先给一句话核心定义，再给 2–4 条关键要点或一个具体例子/公式；对比类问题直接点出主要差异。',
  '2. 不超过 380 字，用中文短句，可用「1. 2. 3.」分行，不要客套开头或结尾。',
  '3. 用户用中文问就用中文答，用英文问就用英文答；不要编造出处编号。',
  '4. 只输出 JSON，不要 Markdown 代码块：{"answer":"回答正文"}',
].join('\n');

export function generalAskSystemPrompt(locale: 'zh' | 'en' = 'zh'): string {
  if (locale !== 'en') return GENERAL_ASK_SYSTEM_PROMPT;
  return [
    'You are a study Q&A assistant. The user\'s personal library has no directly relevant material, so answer accurately and clearly from your own knowledge.',
    'Requirements:',
    '1. For concepts, start with a one-sentence core definition, then give 2–4 key points or a concrete example/formula; for comparisons, state the main differences directly.',
    '2. Keep the answer under 200 words, use short English sentences with numbered lines if helpful, and skip polite openings or closings.',
    '3. ALWAYS answer in English regardless of the question language; do not invent citation numbers.',
    '4. Output JSON only, no Markdown code fences: {"answer":"Answer text"}',
  ].join('\n');
}

export function searchSystemPrompt(locale: 'zh' | 'en' = 'zh'): string {
  if (locale !== 'en') return SEARCH_SYSTEM_PROMPT;
  return [
    'You are a study Q&A assistant. Answer the user\'s question using the provided passages from their own study materials.',
    'Hard requirements:',
    '1. Prefer the given passages; end every claim from a passage with its index like [1] or [2][3], using only indices that exist in the passage list.',
    '2. If the passages cover only part of the question or none of it, first state what the passages cover, then supplement with your own knowledge. Start the supplementary part with "Outside material: " and never attach fake citation numbers to it.',
    '3. Keep answer under 200 words: conclusion first, then key reasons or steps; short numbered lines are fine; no filler.',
    '4. ALWAYS write the answer in English regardless of the question or passage language. Translate quoted ideas into English while keeping technical terms and code identifiers.',
    '5. Output JSON only, no Markdown code fences and no explanatory preamble.',
  ].join('\n');
}

export function buildSearchPrompt(
  query: string,
  passages: { index: number; source: string; text: string }[],
  locale: 'zh' | 'en' = 'zh',
): string {
  if (locale === 'en') {
    return [
      'Passages:',
      ...passages.map((p) => `[${p.index}] (from "${p.source}") ${p.text}`),
      '',
      `User question: ${query}`,
      'Write the answer in English. Output format (strictly follow; keep JSON keys unchanged):',
      '{"answer":"Answer text in English with [n] citations","used":[1,2]}',
    ].join('\n');
  }
  return [
    '片段列表：',
    ...passages.map((p) => `[${p.index}]（来自「${p.source}」）${p.text}`),
    '',
    `用户问题：${query}`,
    '输出格式（严格遵守，字段名不要改）：',
    '{"answer":"回答正文，含 [n] 标注","used":[1,2]}',
  ].join('\n');
}
