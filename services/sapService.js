const axios = require("axios");
const fs= require("fs");
const path= require("path");
const os= require("os");

/**
 * Downloads an IFlow artifact ZIP from SAP CPI Design Time API.
 *
 * @param {Object} params
 * @param {string} params.tenantUrl   - Base URL of the CPI tenant (no trailing slash)
 * @param {string} params.flowId      - Integration flow artifact ID
 * @param {string} params.flowVersion - Artifact version, e.g. "active" or a semver string
 * @param {string} params.accessToken - Bearer token obtained via getAccessToken()
 * @returns {Promise<string>}         - Absolute path to the downloaded ZIP file (in OS temp dir)
 * @throws {Error}                    - On non-200 status or non-ZIP response body
 */
const downloadIFlow = async({ tenantUrl, flowId, flowVersion, accessToken }) => {
  const apiUrl = `${tenantUrl}/api/v1/IntegrationDesigntimeArtifacts(Id='${flowId}',Version='${flowVersion}')/$value`;

  let response;
  try {
    response = await axios.get(apiUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/octet-stream",
      },
      responseType: "arraybuffer",
    });
  } catch (err) {
    const status = err.response?.status;
    const body = err.response?.data
      ? Buffer.from(err.response.data).toString("utf8", 0, 500)
      : err.message;
    throw new Error(`SAP CPI API call failed (${status}): ${body}`);
  }

  // Validate the response is actually a ZIP (PK magic bytes)
  const buffer = Buffer.from(response.data);
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new Error(
      `Downloaded content is not a valid ZIP file. First bytes: ${buffer.slice(0, 8).toString("hex")}`
    );
  }
  const zipPath = path.join(
          __dirname,
          "../uploads",
          `${flowId}.zip`
      );
  fs.writeFileSync(zipPath, buffer);

  return zipPath;
}

module.exports = downloadIFlow;
