const amqp = require("amqplib");
const Rider = require("./Rider");

let channel;

const RIDER_CREATED_QUEUE = "rider_created";
const RIDER_EVENTS_QUEUE = "rider_events";
const ORDER_EVENTS_QUEUE = "order_events";

const sendToQueue = (queue, payload, logLabel) => {
  if (!channel) {
    throw new Error("RabbitMQ channel is not initialized");
  }

  channel.sendToQueue(
    queue,
    Buffer.from(JSON.stringify(payload)),
    { persistent: true }
  );

  console.log(`${logLabel} event sent to RabbitMQ`);
};

const publishRiderCreated = async (rider) => {
  const message = {
    event: "RIDER_CREATED",
    data: {
      riderId: rider._id.toString(),
      name: rider.name,
      email: rider.email,
      phone: rider.phone,
      vehicleType: rider.vehicleType
    }
  };

  sendToQueue(RIDER_CREATED_QUEUE, message, "RIDER_CREATED");
};

const publishRiderEvent = async (eventName, rider, extra = {}) => {
  const message = {
    event: eventName,
    data: {
      riderId: rider._id.toString(),
      name: rider.name,
      isAvailable: rider.isAvailable,
      assignedOrderId: rider.assignedOrderId,
      ...extra
    }
  };

  sendToQueue(RIDER_EVENTS_QUEUE, message, eventName);
};

const handleOrderCreated = async (event) => {
  const orderId = event.orderId != null ? String(event.orderId) : null;
  if (!orderId) {
    return;
  }

  const rider = await Rider.findOneAndUpdate(
    { isAvailable: true, assignedOrderId: null },
    { isAvailable: false, assignedOrderId: orderId },
    { new: true }
  );

  if (!rider) {
    console.log(`No available rider for order ${orderId}`);
    return;
  }

  await publishRiderEvent("RIDER_ASSIGNED", rider, { orderId });
  console.log(`Rider ${rider.email} assigned to order ${orderId}`);
};

const handleOrderCancelled = async (event) => {
  const orderId = event.orderId != null ? String(event.orderId) : null;
  if (!orderId) {
    return;
  }

  const rider = await Rider.findOneAndUpdate(
    { assignedOrderId: orderId },
    { isAvailable: true, assignedOrderId: null },
    { new: true }
  );

  if (rider) {
    await publishRiderEvent("RIDER_RELEASED", rider, { orderId });
    console.log(`Rider ${rider.email} released from cancelled order ${orderId}`);
  }
};

const consumeOrderEvents = () => {
  channel.consume(
    ORDER_EVENTS_QUEUE,
    async (message) => {
      if (!message) {
        return;
      }

      let event;
      try {
        event = JSON.parse(message.content.toString());
      } catch (parseError) {
        console.error("Invalid JSON message in order_events:", parseError.message);
        channel.nack(message, false, false);
        return;
      }

      try {
        console.log("\nMessage received:", event);

        if (event.type === "order.created") {
          await handleOrderCreated(event);
        } else if (event.type === "order.cancelled") {
          await handleOrderCancelled(event);
        }

        channel.ack(message);
      } catch (error) {
        console.error("Error processing order event:", error.message);
        channel.nack(message, false, true);
      }
    },
    { noAck: false }
  );
};

const connectRabbitMQ = async () => {
  try {
    const connection = await amqp.connect(process.env.RABBITMQ_URL);
    channel = await connection.createChannel();

    await channel.assertQueue(RIDER_CREATED_QUEUE, { durable: true });
    await channel.assertQueue(RIDER_EVENTS_QUEUE, { durable: true });
    await channel.assertQueue(ORDER_EVENTS_QUEUE, { durable: true });

    console.log("Rider Service connected to RabbitMQ");

    consumeOrderEvents();
  } catch (error) {
    console.error("RabbitMQ connection failed:", error.message);

    process.exit(1);
  }
};

module.exports = {
  connectRabbitMQ,
  publishRiderCreated,
  publishRiderEvent
};
