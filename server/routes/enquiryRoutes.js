import express from "express";
import rateLimit from "express-rate-limit";
import { submitEnquiry } from "../controllers/enquiryController.js";

const router = express.Router();

const enquiryRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many enquiries sent from this IP. Please try again later.",
  },
});

router.post("/", enquiryRateLimiter, submitEnquiry);

export default router;
