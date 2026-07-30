const { buildResourcePrompt } = require('./resourcePrompt');

// On-demand resource creation (worksheet, rubric, video prompt, poster prompt, "other").
// IMPORTANT: this only ever calls the free text model (MODEL below). It never calls a paid
// image/video generation API — for video/poster it just writes a ready-to-paste prompt for
// the teacher to use themselves in the Gemini app / Google Flow. No billing, ever.
const ACCESS_CODE = process.env.ACCESS_CODE;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MODEL = 'gemini-2.5-flash';

const FORCED_KIND = {
  video: 'video',
  poster: 'image',
  worksheet: 'text',
  rubric: 'text',
};

const MESSAGES = {
  vi: {
    wrongAccessCode: 'Sai mã truy cập',
    missingFields: 'Thiếu thông tin bắt buộc',
    noValidResponse: 'Không nhận được phản hồi hợp lệ từ mô hình',
    badJson: 'Phản hồi không đúng định dạng JSON',
    serverError: 'Lỗi máy chủ',
  },
  en: {
    wrongAccessCode: 'Incorrect access code',
    missingFields: 'Missing required information',
    noValidResponse: 'Did not receive a valid response from the model',
    badJson: 'Model response was not valid JSON',
    serverError: 'Server error',
  },
};

exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Content-Type': 'application/json',
  };

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  if (!GEMINI_API_KEY) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Server missing GEMINI_API_KEY' }) };
  }

  let payload;
  try {
    payload = JSON.parse(event.body);
  } catch (e) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON body' }) };
  }

  const { accessCode, resourceType, detail, context, language } = payload;
  const lang = language === 'en' ? 'en' : 'vi';
  const msg = MESSAGES[lang];

  if (ACCESS_CODE && accessCode !== ACCESS_CODE) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: msg.wrongAccessCode }) };
  }

  if (!resourceType || !detail || !context) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: msg.missingFields }) };
  }

  const { subject, grade, topic, skill, strategyTitle, strategies } = context;

  const strategiesText = (strategies || [])
    .map((s) => `- ${s.name}: ${s.description || ''}`)
    .join('\n');

  const userContent = lang === 'en'
    ? `
Subject: ${subject || ''}
Grade: ${grade || ''}
Topic: ${topic || ''}
Skill: ${skill || ''}
Strategy name: ${strategyTitle || ''}
Strategy details:
${strategiesText}

resource_type: ${resourceType}
detail (teacher's description): ${detail}
`.trim()
    : `
Môn học: ${subject || ''}
Khối lớp: ${grade || ''}
Chủ đề: ${topic || ''}
Kỹ năng: ${skill || ''}
Tên chiến lược: ${strategyTitle || ''}
Chi tiết chiến lược:
${strategiesText}

resource_type: ${resourceType}
detail (mô tả của giáo viên): ${detail}
`.trim();

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: userContent }] }],
          systemInstruction: { parts: [{ text: buildResourcePrompt(lang) }] },
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.7,
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      return { statusCode: response.status, headers, body: JSON.stringify({ error: 'Gemini API error', detail: errText }) };
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return { statusCode: 502, headers, body: JSON.stringify({ error: msg.noValidResponse }) };
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      return { statusCode: 502, headers, body: JSON.stringify({ error: msg.badJson, raw: rawText }) };
    }

    // Resource types with a fixed kind are enforced server-side regardless of what the model returned,
    // so a video/poster request can never accidentally be treated as something requiring a paid call.
    const kind = FORCED_KIND[resourceType] || (['text', 'image', 'video'].includes(parsed.kind) ? parsed.kind : 'text');

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        kind,
        title: parsed.title || '',
        content: parsed.content || '',
        prompt: parsed.prompt || '',
      }),
    };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: msg.serverError, detail: String(err) }) };
  }
};
