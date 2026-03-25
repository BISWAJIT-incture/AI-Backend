const express = require("express");
const router = express.Router();
const Tenant = require("../models/Tenant");
const axios = require("axios");
const generateTestDocService = require("../services/generateTestDocService");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const tsdGenerationService = require("../services/tsdGenerationService");

//multer setup

const uploadDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  }
});

const upload = multer({ storage });

// CREATE TENANT
router.post("/register-tenant", async (req, res) => {
  try {
    const { tenantName, hostUrl } = req.body;

    if (!tenantName || !hostUrl) {
      return res.status(400).json({
        success: false,
        message: "tenantName and hostUrl are required",
      });
    }

    // Normalize hostUrl (remove trailing slash if exists)
    const cleanHostUrl = hostUrl.endsWith("/")
      ? hostUrl.slice(0, -1)
      : hostUrl;

    // Append Integration Packages API
    const integrationPackagesUrl = `${cleanHostUrl}/api/v1/IntegrationPackages`;

    const tenant = new Tenant({
      tenantName,
      hostUrl: cleanHostUrl,
      integrationPackagesUrl,
      isAuthenticated: false, // default
    });

    await tenant.save();

    res.status(201).json({
      success: true,
      message: "Tenant registered successfully",
      data: tenant,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

// GET ALL TENANTS
router.get("/tenants", async (req, res) => {
  try {
    const tenants = await Tenant.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: tenants.length,
      data: tenants,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch tenants",
    });
  }
});

router.post("/authenticate-tenant", async (req, res) => {
  try {
    const { tenantId, accessToken } = req.body;

    if (!tenantId || !accessToken) {
      return res.status(400).json({
        success: false,
        message: "tenantId and accessToken are required",
      });
    }

    const tenant = await Tenant.findById(tenantId);

    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: "Tenant not found",
      });
    }

    // Call CPI using provided token
    const response = await axios.get(
      tenant.integrationPackagesUrl,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        timeout: 8000,
      }
    );

    if (response.status === 200) {
      tenant.isAuthenticated = true;
      await tenant.save();

      return res.json({
        success: true,
        message: "Tenant authenticated successfully",
      });
    }

    throw new Error("CPI check failed");

  } catch (error) {

    if (req.body.tenantId) {
      await Tenant.findByIdAndUpdate(req.body.tenantId, {
        isAuthenticated: false,
      });
    }

    return res.status(401).json({
      success: false,
      message: "Authentication failed",
    });
  }
});

router.post("/test-oauth-connection", async (req, res) => {
  try {
    const { clientId, clientSecret, tokenUrl } = req.body;

    const tokenResponse = await axios.post(
      tokenUrl,
      new URLSearchParams({
        grant_type: "client_credentials",
      }),
      {
        auth: {
          username: clientId,
          password: clientSecret,
        },
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );

    const accessToken = tokenResponse.data.access_token;

    return res.status(200).json({
      success: true,
      message: "Token generated successfully",
      accessToken,
      expiresIn: tokenResponse.data.expires_in,
    });

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "OAuth connection failed",
    });
  }
});

// DELETE TENANT
router.delete("/delete-tenant/:tenantId", async (req, res) => {
  try {
    const { tenantId } = req.params;

    const tenant = await Tenant.findByIdAndDelete(tenantId);

    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: "Tenant not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Tenant deleted successfully",
      data: tenant,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to delete tenant",
    });
  }
});

router.post(
  "/generate-test-docs",
  upload.any(),
  generateTestDocService
);

router.post(
  "/generate-tsd-docs",
  upload.any(),
  tsdGenerationService
);
module.exports = router;