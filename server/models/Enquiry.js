import mongoose from "mongoose";

const enquirySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [100, "Name cannot exceed 100 characters"],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
      maxlength: [160, "Email cannot exceed 160 characters"],
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
      maxlength: [20, "Phone number cannot exceed 20 characters"],
    },
    type: {
      type: String,
      trim: true,
      default: "General Enquiry",
      maxlength: [80, "Enquiry type cannot exceed 80 characters"],
    },
    message: {
      type: String,
      required: [true, "Message is required"],
      trim: true,
      maxlength: [2000, "Message cannot exceed 2000 characters"],
    },
    recipientEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "jeroneenterprises@gmail.com",
    },
    deliveryStatus: {
      type: String,
      enum: ["sent", "not_configured", "failed"],
      default: "not_configured",
    },
    deliveryProvider: {
      type: String,
      trim: true,
      default: "",
    },
    deliveryError: {
      type: String,
      trim: true,
      default: "",
    },
    sourceIp: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

enquirySchema.index({ createdAt: -1 });
enquirySchema.index({ deliveryStatus: 1, createdAt: -1 });

export default mongoose.model("Enquiry", enquirySchema);
