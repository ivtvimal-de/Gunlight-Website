import { Enquiry } from "../storage/models.js";
import {
  getEnquiryRecipientEmail,
  sendEnquiryEmail,
} from "../utils/enquiryMailer.js";

/**
 * POST /api/enquiries (Public, rate-limited)
 * Validates and persists a customer enquiry and sends it via HTTPS mail delivery
 * to the configured company email (defaults to jeroneenterprises@gmail.com).
 */
export async function submitEnquiry(req, res, next) {
  try {
    const body = req.body || {};

    // Invisible bot honeypot field
    if (body.website && String(body.website).trim()) {
      return res.status(200).json({
        success: true,
        saved: false,
        emailDelivered: true,
        recipientEmail: getEnquiryRecipientEmail(),
        message: "Enquiry received.",
      });
    }

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const rawPhone = String(body.phone || "").trim();
    const normalizedPhone = rawPhone.replace(/\s+/g, "");
    const type = String(body.type || "").trim() || "General Enquiry";
    const message = String(body.message || "").trim();

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Name is required.",
      });
    }
    if (name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Name cannot exceed 100 characters.",
      });
    }

    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "Phone number is required.",
      });
    }
    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid 10-digit Indian mobile number.",
      });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    if (!message) {
      return res.status(400).json({
        success: false,
        message: "Message is required.",
      });
    }
    if (message.length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Message cannot exceed 2000 characters.",
      });
    }

    const recipientEmail = getEnquiryRecipientEmail();
    const enquiry = await Enquiry.create({
      name,
      email,
      phone: normalizedPhone,
      type: type.slice(0, 80),
      message,
      recipientEmail,
      sourceIp: String(req.ip || "").slice(0, 80),
    });

    const mailResult = await sendEnquiryEmail(enquiry);

    enquiry.deliveryStatus = mailResult.delivered
      ? "sent"
      : mailResult.configured
      ? "failed"
      : "not_configured";
    enquiry.deliveryProvider = mailResult.provider || "";
    enquiry.deliveryError = mailResult.error ? String(mailResult.error).slice(0, 400) : "";
    await enquiry.save();

    if (!mailResult.delivered) {
      console.warn(
        `[Enquiry ${enquiry._id}] Email not delivered (${enquiry.deliveryStatus}): ${mailResult.error}`
      );
    }

    return res.status(201).json({
      success: true,
      saved: true,
      enquiryId: enquiry._id,
      recipientEmail,
      emailDelivered: Boolean(mailResult.delivered),
      deliveryStatus: enquiry.deliveryStatus,
      message: mailResult.delivered
        ? `Enquiry sent to ${recipientEmail}.`
        : "Enquiry saved. Mail transport is awaiting configuration.",
    });
  } catch (err) {
    return next(err);
  }
}
