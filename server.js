import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import axios from "axios";

import fs from "fs";
import path from "path";
import { marked } from "marked";
import puppeteer from "puppeteer";

import authRoutes from "./routes/auth.js";
import tenantRoutes from "./routes/tenant.routes.js";
import screen4Routes from "./routes/screen4.js";
import tsdGenerationRoutes from "./routes/tsdgenaration.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

/* ---------- Middleware ---------- */
app.use(cors());
app.use(express.json());

/* ---------- Markdown → PDF Generator ---------- */
const generatePdfFromMd = async (fileName) => {
  const mdPath = path.join(process.cwd(), "uploads", fileName);
  const pdfName = fileName.replace(".md", ".pdf");
  const pdfPath = path.join(process.cwd(), "uploads", pdfName);

  // ✅ cache (avoid regenerating)
  if (fs.existsSync(pdfPath)) return pdfName;

  const mdContent = fs.readFileSync(mdPath, "utf-8");

  const htmlContent = `
<html>
<head>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono&display=swap');

    body {
      font-family: 'Inter', sans-serif;
      max-width: 850px;
      margin: auto;
      padding: 50px 30px;
      line-height: 1.75;
      color: #1f2937;
      background: #ffffff;
    }

    /* Headings */
    h1 {
      font-size: 32px;
      font-weight: 700;
      margin-bottom: 16px;
      border-bottom: 2px solid #e5e7eb;
      padding-bottom: 10px;
    }

    h2 {
      font-size: 24px;
      font-weight: 600;
      margin-top: 32px;
      margin-bottom: 12px;
      color: #111827;
    }

    h3 {
      font-size: 18px;
      font-weight: 600;
      margin-top: 24px;
      margin-bottom: 8px;
      color: #374151;
    }

    p {
      margin: 12px 0;
      font-size: 15px;
      color: #374151;
    }

    /* Lists */
    ul, ol {
      padding-left: 20px;
      margin: 12px 0;
    }

    li {
      margin: 6px 0;
    }

    /* Code inline */
    code {
      font-family: 'JetBrains Mono', monospace;
      background: #f3f4f6;
      padding: 3px 6px;
      border-radius: 6px;
      font-size: 13px;
      color: #111827;
    }

    /* Code block */
    pre {
      background: #0f172a;
      color: #e5e7eb;
      padding: 16px;
      border-radius: 10px;
      overflow-x: auto;
      font-size: 13px;
      line-height: 1.5;
      margin: 16px 0;
      box-shadow: 0 4px 14px rgba(0,0,0,0.1);
    }

    pre code {
      background: transparent;
      padding: 0;
      color: inherit;
    }

    /* Tables */
    table {
      border-collapse: collapse;
      width: 100%;
      margin: 20px 0;
      font-size: 14px;
      border-radius: 10px;
      overflow: hidden;
      box-shadow: 0 2px 10px rgba(0,0,0,0.05);
    }

    th {
      background: #f9fafb;
      text-align: left;
      padding: 12px;
      font-weight: 600;
      border-bottom: 1px solid #e5e7eb;
    }

    td {
      padding: 12px;
      border-bottom: 1px solid #f1f5f9;
    }

    tr:nth-child(even) {
      background: #fafafa;
    }

    /* Blockquote */
    blockquote {
      border-left: 4px solid #16a34a;
      padding-left: 16px;
      color: #4b5563;
      margin: 16px 0;
      font-style: italic;
      background: #f9fafb;
      padding: 12px 16px;
      border-radius: 6px;
    }

    /* Links */
    a {
      color: #16a34a;
      text-decoration: none;
      font-weight: 500;
    }

    /* Horizontal line */
    hr {
      border: none;
      border-top: 1px solid #e5e7eb;
      margin: 30px 0;
    }

    /* Images */
    img {
      max-width: 100%;
      border-radius: 10px;
      margin: 16px 0;
    }

    /* Scrollbar (for code blocks) */
    pre::-webkit-scrollbar {
      height: 6px;
    }

    pre::-webkit-scrollbar-thumb {
      background: #4b5563;
      border-radius: 4px;
    }

  </style>
</head>
<body>
  ${marked(mdContent)}
</body>
</html>
`;

  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  const page = await browser.newPage();
  await page.setContent(htmlContent, { waitUntil: "networkidle0" });

  await page.pdf({
    path: pdfPath,
    format: "A4",
    printBackground: true,
  });

  await browser.close();

  return pdfName;
};

/* ---------- CPI Token ---------- */
async function getAccessToken() {
  try {
    const response = await axios.post(
      process.env.CPI_TOKEN_URL,
      "grant_type=client_credentials",
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        auth: {
          username: process.env.CPI_CLIENT_ID,
          password: process.env.CPI_CLIENT_SECRET
        }
      }
    );

    return response.data.access_token;

  } catch (error) {
    console.error("Token Error:", error.response?.data || error.message);
    throw error;
  }
}

/* ---------- Deploy Flow ---------- */
app.post("/api/deploy-flow", async (req, res) => {
  try {
    console.log("Deploy request:", req.body);

    const token = await getAccessToken();

    const response = await axios.post(
      process.env.CPI_API_URL,
      req.body,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        }
      }
    );

    res.json({
      message: "Flow deployed successfully",
      data: response.data
    });

  } catch (error) {
    console.error("Deployment Error:", error.response?.data || error.message);

    res.status(500).json({
      message: "Deployment failed",
      error: error.response?.data
    });
  }
});

/* ---------- Root ---------- */
app.get("/", (req, res) => {
  res.send("Backend is running 🚀");
});

/* ---------- Routes ---------- */
app.use("/api/auth", authRoutes);
app.use("/api", tenantRoutes);
app.use("/api/screen4", screen4Routes);
app.use("/iflow", tsdGenerationRoutes);

/* ---------- File Preview + Download ---------- */
app.get("/files/:id", async (req, res) => {
  try {
    let fileName = req.params.id;

    // ✅ Convert MD → PDF automatically
    if (fileName.endsWith(".md")) {
      fileName = await generatePdfFromMd(fileName);
    }

    const filePath = path.join(process.cwd(), "uploads", fileName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).send("File not found");
    }

    // 👇 Preview in iframe
    if (req.query.preview === "true") {
      res.sendFile(filePath);
    } 
    // 👇 Download
    else {
      res.download(filePath);
    }

  } catch (err) {
    console.error("File Error:", err);
    res.status(500).send("Error processing file");
  }
});

/* ---------- MongoDB ---------- */
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected ✅"))
  .catch((err) => console.error("DB Error:", err));

/* ---------- Server ---------- */
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT} 🚀`);
});