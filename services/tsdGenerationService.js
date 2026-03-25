const path = require("path");
const fs = require("fs");
const { extractZip, cleanupFolder, scanIFlowFiles, readIFlowContents, CreateTsdFile, readIFlowContentsForTsd } = require("../services/fileService");
const getAccessToken = require("../services/authService");
const downloadIFlow = require("../services/sapService");
const payloadGenerator = require("../services/payloadGenerator");
const TsdPromptGenerator = require("../Prompts/TsdPromptGenerator");

const tsdGenerationService = async (req, res) => {
    let extractedFolder = null;
    let uploadedZipPath = null;

    try {
        console.log("API CALLED:", Date.now());

        const isFileUpload = req.files && req.files.length > 0;

        if (isFileUpload) {
            const file = req.files?.[0];

            if (!file) {
                return res.status(400).send("No file uploaded");
            }
            uploadedZipPath = file.path;
            if (!fs.existsSync(uploadedZipPath)) {
                throw new Error("ZIP file not found");
            }
            console.log("ZIP PATH:", uploadedZipPath);
            console.log("EXISTS:", fs.existsSync(uploadedZipPath));
            const flowId = path.basename(file.originalname, ".zip");
            extractedFolder = await extractZip(uploadedZipPath, flowId);
            const filePaths = scanIFlowFiles(extractedFolder);
            console.log(filePaths);
            const fileContents = readIFlowContents(filePaths);
            console.log("Extracted Folder:", extractedFolder);
            // AI to be implemented if needed
        }
        else {
            const {
                tenantUrl,
                tokenUrl,
                clientId,
                clientSecret,
                flowId,
                flowVersion = "active",
            } = req.body;
            if (!tokenUrl || !clientId || !clientSecret || !flowId) {
                return res.status(400).json({
                    error:
                        "Provide either a ZIP file upload, or JSON body with: tenantUrl, tokenUrl, clientId, clientSecret, flowId.",
                });
            }

            const accessToken = await getAccessToken({ tokenUrl, clientId, clientSecret });
            const zipPath = await downloadIFlow({ tenantUrl, flowId, flowVersion, accessToken });
            uploadedZipPath = zipPath;
            extractedFolder = await extractZip(zipPath, flowId);
            const filePaths = scanIFlowFiles(extractedFolder);
            console.log("########", filePaths);
            fileContents = readIFlowContentsForTsd(filePaths);
            const prompt = TsdPromptGenerator + fileContents;
            AIResponse = await payloadGenerator(prompt);
            const markdownResponse = AIResponse.content[0].text;
            console.log("#############", markdownResponse);
            const url = await CreateTsdFile(flowId, markdownResponse, req);
            return res.status(200).json({ status: "Success", Url: url });
        }

    } catch (err) {
        console.log(err.message);
        return res.status(500).send("Error");
    }
    finally {
        // Always cle an up temp files/folders regardless of success or failure
        if (uploadedZipPath && fs.existsSync(uploadedZipPath)) {
            fs.unlinkSync(uploadedZipPath);
        }
        if (extractedFolder) cleanupFolder(extractedFolder);
    }
};

module.exports = tsdGenerationService;