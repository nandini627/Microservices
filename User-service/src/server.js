require("dotenv").config();

const express =
  require("express");

const connectDB =
  require("./db");

const {
  connectRabbitMQ
} =
  require("./rabbitmq");

const userRoutes =
  require("./userRoutes");

const app =
  express();

app.use(
  express.json()
);

app.use(
  "/api/users",
  userRoutes
);

app.get(
  "/health",
  (req, res) => {

    res.json({
      service:
        "user-service",

      status:
        "running"
    });
  }
);

const PORT =
  process.env.PORT || 5001;

const startServer =
  async () => {

    await connectDB();

    await connectRabbitMQ();

    app.listen(
      PORT,
      () => {

        console.log(
          `User Service running on ${PORT}`
        );
      }
    );
  };

startServer();