const AdmZip = require("adm-zip");
const path = require("path");
const fs = require("fs");

const extractZip = async (zipPath, flowId) => {
    const extractedFolder = path.join(
        __dirname,
        "../uploads",
        `${flowId}_${Date.now()}`
    );


    //fs.mkdirSync(extractedFolder, { recursive: true });
    try {
        const zip = new AdmZip(zipPath);
        zip.extractAllTo(extractedFolder, true);
        console.log("working");


    }
    catch (err) {
        cleanupFolder(extractedFolder);
        throw new Error(`Failed to extract ZIP "${zipPath}": ${err.message}`);
    }

    return extractedFolder;
};

const cleanupFolder = (folderPath) => {
    if (folderPath && fs.existsSync(folderPath)) {
        fs.rmSync(folderPath, { recursive: true, force: true });
    }
}

const scanIFlowFiles = (extractedFolder) => {
    const resourceBase = path.join(extractedFolder, "src", "main", "resources");

    const iflwDir = path.join(resourceBase, "scenarioflows", "integrationflow");
    const scriptDir = path.join(resourceBase, "script");
    const xsdDir = path.join(resourceBase, "xsd");
    const mappingDir = path.join(resourceBase, "mapping");
    const wsdlDir = path.join(resourceBase, "wsdl");

    let iflwFile = null;
    const iflwMatches = listFilesWithExt(iflwDir, ".iflw");
    if (iflwMatches.length > 0) {
        iflwFile = iflwMatches[0];
    } else {
        console.warn("[iflowParser] No .iflw file found in", iflwDir);
    }
    const wsdlFiles = listFilesWithExt(wsdlDir, ".wsdl", true);

    return {
        iflwFile,
        scriptFiles: listFilesWithExt(scriptDir, ".groovy"),
        xsdFiles: listFilesWithExt(xsdDir, ".xsd"),
        mappingFiles: listFilesWithExt(mappingDir, ".mmap"),
        xsltFiles: listFilesWithExt(mappingDir, ".xslt"),
        wsdlFiles,
    };
}

const listFilesWithExt = (dirPath, ext, recursive = false) => {
    if (!fs.existsSync(dirPath)) return [];

    const results = [];

    for (const entry of fs.readdirSync(dirPath)) {
        const fullPath = path.join(dirPath, entry);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory() && recursive) {
            results.push(...listFilesWithExt(fullPath, ext, recursive));
        } else if (stat.isFile() && entry.endsWith(ext)) {
            results.push(fullPath);
        }
    }

    return results;
}

const readIFlowContents = (filePaths) => {
    let contents = "";
    contents += "\n--------------------- IFLW FILE ------------------------\n";
    if (filePaths.iflwFile) {
        contents += readFileText(filePaths.iflwFile);
    } else {
        contents += "(no .iflw file found)\n";
    }

    const sections = [
        { title: "Script Files", files: filePaths.scriptFiles },
        { title: "XSD Files", files: filePaths.xsdFiles },
        { title: "Mapping Files", files: filePaths.mappingFiles },
        { title: "XSLT Files", files: filePaths.xsltFiles },
        { title: "WSDL Files", files: filePaths.wsdlFiles },
    ];

    for (const { title, files } of sections) {
        contents += `\n------------------ ${title} -------------------\n`;
        if (files.length === 0) {
            contents += "(none found)\n";
            continue;
        }
        for (const filePath of files) {
            const filename = path.basename(filePath);
            contents += `\n------ ${filename} ------\n`;
            contents += readFileText(filePath);
        }
    }

    return contents;
}

const readFileText = (filePath) => {
    try {
        return fs.readFileSync(filePath, "utf8");
    } catch (err) {
        console.warn(`[fileService] Could not read file "${filePath}": ${err.message}`);
        return "";
    }
}

const readIFlowContentsForTsd = (filePaths) => {
    let contents = "";
    contents += "\n--------------------- IFLW FILE ------------------------\n";

    // Case 1: if it's a single file path
    if (filePaths.iflwFile && filePaths.iflwFile.endsWith(".iflw")) {
        const filename = path.basename(filePaths.iflwFile);
        contents += `\n------ ${filename} ------\n`;
        contents += readFileText(filePaths.iflwFile);
    } 

    // Case 2: if it's a directory → read all .iflw files
    else if (filePaths.iflwFile && fs.existsSync(filePaths.iflwFile)) {
        const files = fs.readdirSync(filePaths.iflwFile);

        const iflwFiles = files.filter(file => file.endsWith(".iflw"));

        if (iflwFiles.length === 0) {
            contents += "(no .iflw file found)\n";
        } else {
            for (const file of iflwFiles) {
                const fullPath = path.join(filePaths.iflwFile, file);
                contents += `\n------ ${file} ------\n`;
                contents += readFileText(fullPath);
            }
        }
    } 

    else {
        contents += "(no .iflw file found)\n";
    }

    return contents;
};

const runGenerationPipeline = (flowId, markdownResponse, req) => {
    const mdPath = path.join(__dirname,
        "../uploads", `${flowId}_${Date.now()}.md`);

    try {
        // Generate markdown via Gemini
        fs.writeFileSync(mdPath, markdownResponse, "utf8");
        // Extract file name
        const fileName = path.basename(mdPath);

        // Return downloadable URL instead of streaming
        const downloadUrl = `${req.protocol}://${req.get("host")}/files/${fileName}`;

        return downloadUrl
    } catch (err) {
        // Clean up if an error happens before / during streaming
        if (fs.existsSync(mdPath)) fs.unlinkSync(mdPath);
        throw err; // re-throw so the caller can respond with an error
    }
}

const CreateTsdFile = (flowId, markdownResponse, req) => {
     const fileName = `${flowId}_${Date.now()}.md`;

  const filePath = path.join(__dirname, "../uploads", fileName);

  try {
    // Write TSD content
    fs.writeFileSync(filePath, markdownResponse, "utf8");

    // Generate download URL
    const downloadUrl = `${req.protocol}://${req.get("host")}/files/${fileName}`;

    return downloadUrl;

  } catch (err) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    throw err;
  }
}

module.exports = { extractZip, cleanupFolder, scanIFlowFiles, readIFlowContents, runGenerationPipeline,CreateTsdFile,readIFlowContentsForTsd }