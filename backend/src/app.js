
const express = require("express");
const cors = require("cors");

const { authRoutes, weatherRoutes, activityRoutes } = require("./routes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/weather", weatherRoutes);
app.use("/api/activities", activityRoutes);

app.use("/api/invitations", require("./routes/invitations.routes"));

module.exports = app;