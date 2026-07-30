const { SYSTEM_PROMPT } = require('./systemPrompt');

// Simple shared access code so the free API key isn't wide open to the whole internet.
// Set ACCESS_CODE in Netlify env vars. Leave it unset to disable this check.
const ACCESS_CODE = process.env.ACCESS_CODE;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MODEL = 'gemini-2.5-flash'; // cheap/free-tier model; swap here if Google migrates it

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

  const { accessCode, subject, grade, topic, skill, hasStrategy, existingStrategy } = payload;

  if (ACCESS_CODE && accessCode !== ACCESS_CODE) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'Sai mã truy cập' }) };
  }

  if (!subject || !grade || !topic || !skill || !hasStrategy) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Thiếu thông tin bắt buộc' }) };
  }

  const userContent = `
Môn học: ${subject}
Khối lớp: ${grade}
Mục tiêu học tập / chủ đề: ${topic}
Kỹ năng cần dạy: ${skill}
Đã có chiến lược: ${hasStrategy}
${hasStrategy === 'yes' ? `Chiến lược đã chọn: ${existingStrategy || ''}` : ''}
`.trim();

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: userContent }] }],
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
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
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Không nhận được phản hồi hợp lệ từ mô hình' }) };
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Phản hồi không đúng định dạng JSON', raw: rawText }) };
    }

    return { statusCode: 200, headers, body: JSON.stringify(parsed) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Lỗi máy chủ', detail: String(err) }) };
  }
};
