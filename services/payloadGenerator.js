require("dotenv").config();
const axios = require("axios");

let cachedToken;

const payloadGenerator = async (prompt) => {
  try {
    const token = await TokenGenerate();
    const response = await callAI(token, prompt);
    return response;
  } catch (err) {
    console.log(err);
  }
};

async function TokenGenerate() {
  try {
    const response = await axios.post(
      process.env.AI_AUTH_URL,
      "grant_type=client_credentials",
      {
        auth: {
          username: process.env.AI_CLIENT_ID,
          password: process.env.AI_CLIENT_SECRET,
        },
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );

    cachedToken = response.data.access_token;
    return cachedToken;
  } catch (err) {
    console.error("Token error:", err.response?.data || err.message);
  }
}

const callAI = async (token, prompt) => {
  try {
    const response = await axios.post(
      "https://api.ai.prod.eu-central-1.aws.ml.hana.ondemand.com/v2/inference/deployments/d83b41fb8ab8e226/invoke",
      {
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 32000,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      },
      {
        headers: {
          "Content-Type": "application/json",
          "Accept":"application/json",
          "AI-Resource-Group": "default",
          Authorization: `Bearer ${token}`,
        },
      }
    );

    return response.data; // ✅ correct
  } catch (err) {
    console.error("AI call error:", err.response?.data || err.message);
  }
};

module.exports = payloadGenerator;