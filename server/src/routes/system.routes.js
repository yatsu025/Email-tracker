import { Router } from "express";
import { config } from "../config.js";
import { asyncHandler } from "../lib/errors.js";
import { checkTunnel } from "../services/tunnelCheck.js";

const router = Router();

router.get("/tracking/status", asyncHandler(async (req, res) => {
  res.json({ publicUrl: config.publicUrl, ...(await checkTunnel(config.publicUrl)) });
}));

export default router;
