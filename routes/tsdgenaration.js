// routes/tsdRoutes.js
const express = require("express");
const router = express.Router();

const tsdGenerationService = require("../services/tsdGenerationService");

router.post("/tsd-generate/:isArtifactId", async (req, res) => {
    try {
        const isConnection = req.body;
        const { isArtifactId } = req.params;

        const result = await tsdGenerationService.generateTsd(isConnection, isArtifactId);

        res.status(200).json(result);
    } catch (error) {
        res.status(500).json({ message: "Error generating TSD" });
    }
});

module.exports = router;