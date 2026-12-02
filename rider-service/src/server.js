require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectDB = require("./db");
const { connectRabbitMQ } = require("./rabbitmq");
const riderRoutes = require("./riderRoutes");

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/riders", riderRoutes);

app.get("/health", (req, res) => {
  res.json({
    service: "rider-service",
    status: "running"
  });
});

const PORT = process.env.PORT || 5003;

const startServer = async () => {
  await connectDB();
  await connectRabbitMQ();

  app.listen(PORT, () => {
    console.log(`Rider Service running on ${PORT}`);
  });
};

startServer().catch((error) => {
  console.error("Failed to start Rider Service:", error);
  process.exit(1);
});
