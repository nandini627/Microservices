const express = require("express");
const mongoose = require("mongoose");
const Rider = require("./Rider");
const { publishRiderCreated, publishRiderEvent } = require("./rabbitmq");

const router = express.Router();

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

router.post("/", async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      vehicleType,
      vehicleNumber,
      currentLocation
    } = req.body;

    if (!name || !email || !phone) {
      return res.status(400).json({
        message: "Name, email, and phone are required"
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingRider = await Rider.findOne({ email: normalizedEmail });

    if (existingRider) {
      return res.status(409).json({
        message: "Rider already exists"
      });
    }

    const rider = await Rider.create({
      name,
      email: normalizedEmail,
      phone,
      ...(vehicleType && { vehicleType }),
      ...(vehicleNumber && { vehicleNumber }),
      ...(currentLocation && { currentLocation })
    });

    await publishRiderCreated(rider);

    res.status(201).json({
      message: "Rider created",
      rider
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        message: error.message
      });
    }

    console.error(error);

    res.status(500).json({
      message: "Something went wrong"
    });
  }
});

router.get("/", async (req, res) => {
  try {
    const filter = {};
    if (req.query.available === "true") {
      filter.isAvailable = true;
    } else if (req.query.available === "false") {
      filter.isAvailable = false;
    }

    const riders = await Rider.find(filter).sort({ createdAt: -1 });
    res.json(riders);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to get riders"
    });
  }
});

router.get("/available", async (req, res) => {
  try {
    const riders = await Rider.find({ isAvailable: true }).sort({ createdAt: -1 });
    res.json(riders);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to get available riders"
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid rider ID" });
    }

    const rider = await Rider.findById(req.params.id);
    if (!rider) {
      return res.status(404).json({ message: "Rider not found" });
    }

    res.json(rider);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to get rider"
    });
  }
});

router.patch("/:id/availability", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid rider ID" });
    }

    const { isAvailable, currentLocation } = req.body;
    const updates = {};

    if (typeof isAvailable === "boolean") {
      updates.isAvailable = isAvailable;
    }

    if (currentLocation && typeof currentLocation === "object") {
      updates.currentLocation = currentLocation;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "Provide isAvailable (boolean) or currentLocation"
      });
    }

    const rider = await Rider.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    if (!rider) {
      return res.status(404).json({ message: "Rider not found" });
    }

    await publishRiderEvent("RIDER_STATUS_UPDATED", rider);

    res.json({
      message: "Rider availability updated",
      rider
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to update rider availability"
    });
  }
});

router.patch("/:id/assign", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid rider ID" });
    }

    const { orderId } = req.body;
    if (!orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }

    const rider = await Rider.findOneAndUpdate(
      { _id: req.params.id, isAvailable: true, assignedOrderId: null },
      { isAvailable: false, assignedOrderId: String(orderId) },
      { new: true }
    );

    if (!rider) {
      const existing = await Rider.findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ message: "Rider not found" });
      }
      return res.status(409).json({ message: "Rider is not available" });
    }

    await publishRiderEvent("RIDER_ASSIGNED", rider, { orderId: String(orderId) });

    res.json({
      message: "Rider assigned to order",
      rider
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to assign rider"
    });
  }
});

router.patch("/:id/complete", async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid rider ID" });
    }

    const existing = await Rider.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: "Rider not found" });
    }

    const completedOrderId = existing.assignedOrderId;
    existing.assignedOrderId = null;
    existing.isAvailable = true;
    await existing.save();

    await publishRiderEvent("RIDER_DELIVERY_COMPLETED", existing, {
      orderId: completedOrderId
    });

    res.json({
      message: "Delivery completed",
      rider: existing
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to complete delivery"
    });
  }
});

module.exports = router;
