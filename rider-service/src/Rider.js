const mongoose = require("mongoose");

const riderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    phone: {
      type: String,
      required: true,
      trim: true
    },

    vehicleType: {
      type: String,
      enum: ["BIKE", "SCOOTER", "BICYCLE", "CAR"],
      default: "BIKE"
    },

    vehicleNumber: {
      type: String,
      default: null,
      trim: true
    },

    isAvailable: {
      type: Boolean,
      default: true
    },

    currentLocation: {
      lat: {
        type: Number,
        default: null
      },
      lng: {
        type: Number,
        default: null
      }
    },

    assignedOrderId: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Rider", riderSchema);
