import express from "express";
import axios from "axios";

const router = express.Router();

let cachedToken = null;
let tokenExpiry = null;

// 🔐 Get OAuth Token
async function getAccessToken() {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken;

  const response = await axios.post(
    process.env.TOKEN_URL,
    "grant_type=client_credentials",
    {
      auth: {
        username: process.env.CLIENT_ID,
        password: process.env.CLIENT_SECRET,
      },
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    }
  );

  cachedToken = response.data.access_token;
  tokenExpiry = Date.now() + response.data.expires_in * 1000;

  return cachedToken;
}

// 📦 Fetch runtime deployment statuses
async function getDeployedArtifacts(token) {
  try {
    const response = await axios.get(
      `${process.env.CPI_BASE_URL}/api/v1/IntegrationRuntimeArtifacts?$format=json`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      }
    );

    const deploymentMap = {};

    for (const artifact of response.data.d.results) {
      const entry = {
        deploymentStatus: artifact.Status || "Unknown",
      };

      deploymentMap[artifact.Id] = entry;
      deploymentMap[artifact.Name] = entry;
    }

    return deploymentMap;
  } catch (err) {
    console.error("Failed to fetch runtime artifacts:", err.message);
    return {};
  }
}

// 📊 Get all packages + iFlows
async function getIflows() {
  const token = await getAccessToken();

  const deploymentMap = await getDeployedArtifacts(token);

  const pkgResponse = await axios.get(
    `${process.env.CPI_BASE_URL}/api/v1/IntegrationPackages?$format=json`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    }
  );

  const packages = pkgResponse.data.d.results;
  const result = [];

  for (const pkg of packages) {
    try {
      const iflowResponse = await axios.get(
        `${process.env.CPI_BASE_URL}/api/v1/IntegrationPackages('${pkg.Id}')/IntegrationDesigntimeArtifacts?$format=json`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const iflows = iflowResponse.data.d.results.map((flow) => {
        const runtime =
          deploymentMap[flow.Id] || deploymentMap[flow.Name] || null;

        return {
          iflowName: flow.Name,
          iflowDescription: flow.Description || "",
          iflowVersion: flow.Version || "N/A",
          deploymentStatus: runtime
            ? runtime.deploymentStatus
            : "Not Deployed",
        };
      });

      const sanitize = (name) => name.replace(/[^a-zA-Z0-9]/g, "");
      const sanitizedName = sanitize(pkg.Name || "");

      let pkgLink;

      if (sanitizedName) {
        pkgLink = `${process.env.CPI_BASE_URL}/itspaces/shell/design/contentpackage/${encodeURIComponent(
          sanitizedName
        )}`;
      } else {
        pkgLink = `${process.env.CPI_BASE_URL}/itspaces/shell/discover`;
      }

      result.push({
        packageName: pkg.Name,
        packageDescription: pkg.ShortText || "",
        packageVersion: pkg.Version || "N/A",
        cpiLink: pkgLink,
        iflows,
      });
    } catch (err) {
      console.error(`Failed to fetch iFlows for package ${pkg.Id}`);
    }
  }

  return result;
}

// 🌐 API
router.get("/iflow-list", async (req, res) => {
  try {
    const data = await getIflows();
    res.json(data);
  } catch (error) {
    console.error(error.response?.data || error.message);
    res.status(500).json(error.response?.data || { error: error.message });
  }
});

export default router;