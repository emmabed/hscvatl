const ACCESS_CODE = process.env.ACCESS_CODE;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const IMAGE_MODEL = 'gemini-2.5-flash-image'; // "Nano Banana" — cheap, ~$0.02-0.04/image

const MESSAGES = {
  vi: {
    wrongAccessCode: 'Sai mã truy cập',
    missingPrompt: 'Thiếu prompt hình ảnh',
    noImage: 'Không tạo được hình ảnh',
    serverError: 'Lỗi máy chủ',
  },
  en: {
    wrongAccessCode: 'Incorrect access code',
    missingPrompt: 'Missing image prompt',
    noImage: 'Could not generate image',
    serverError: 'Server error',
  },
};

const WRAPPER_PROMPT = {
  vi: (prompt) => `Một hình minh họa sư phạm, phong cách sơ đồ/infographic đơn giản, rõ ràng, phù hợp để in cho giáo viên sử dụng trong lớp học. Không có văn bản dài, không có khuôn mặt người thật. Nội dung minh họa: ${prompt}`,
  en: (prompt) => `A pedagogical illustration, simple and clear diagram/infographic style, suitable for a teacher to print and use in the classroom. No long text, no real human faces. Illustration content: ${prompt}`,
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

  const { accessCode, prompt, language } = payload;
  const lang = language === 'en' ? 'en' : 'vi';
  const msg = MESSAGES[lang];

  if (ACCESS_CODE && accessCode !== ACCESS_CODE) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: msg.wrongAccessCode }) };
  }

  if (!prompt) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: msg.missingPrompt }) };
  }

  // Keep illustrations, not photorealistic people — safer + cheaper + more useful for classroom materials.
  const fullPrompt = WRAPPER_PROMPT[lang](prompt);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
          generationConfig: { responseModalities: ['IMAGE'] },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      return { statusCode: response.status, headers, body: JSON.stringify({ error: 'Gemini image API error', detail: errText }) };
    }

    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((p) => p.inlineData);

    if (!imagePart) {
      return { statusCode: 502, headers, body: JSON.stringify({ error: msg.noImage }) };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        mimeType: imagePart.inlineData.mimeType,
        base64: imagePart.inlineData.data,
      }),
    };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: msg.serverError, detail: String(err) }) };
  }
};
