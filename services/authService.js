const qs = require("qs");
const axios= require("axios");

/**
 * Fetches an OAuth 2.0 client_credentials token from SAP BTP.
 *
 * @param {Object} params
 * @param {string} params.tokenUrl    - Full OAuth token endpoint URL
 * @param {string} params.clientId    - OAuth client ID
 * @param {string} params.clientSecret - OAuth client secret
 * @returns {Promise<string>}         - Resolves with the access_token string
 * @throws {Error}                    - On HTTP error or missing token in response
 */
const getAccessToken = async({ tokenUrl, clientId, clientSecret }) => {
  const payload = qs.stringify({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
  });

  let response;
  try {
    response = await axios.post(tokenUrl, payload, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  } catch (err) {
    const detail = err.response?.data ?? err.message;
    throw new Error(`OAuth token request failed: ${JSON.stringify(detail)}`);
  }

  const token = response.data?.access_token;
  if (!token) {
    throw new Error("OAuth response did not contain an access_token.");
  }

  return token;
}
module.exports = getAccessToken;
