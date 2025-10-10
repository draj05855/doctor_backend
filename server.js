import express from "express";
import cors from "cors";
import "dotenv/config";
import connectDB from "./config/mongodb.js";
import connectCloudinary from "./config/cloudinary.js";
import adminRouter from "./routes/adminRoute.js"; // fixed filename
import doctorRouter from "./routes/doctorRoute.js";
import userRouter from "./routes/userRoute.js";

// App config
const app = express();
const port = process.env.PORT || 4002;

// DB + Cloudinary
connectDB();
connectCloudinary();

// Middleware
app.use(express.json());
app.use(cors());

// API routes
app.use("/api/admin", adminRouter);
app.use('/api/doctor',doctorRouter)
app.use('/api/user',userRouter)

// Health check
app.get("/", (req, res) => {
  res.send("API is working");
});

// Start server
app.listen(port, () => console.log(`Server started on port ${port}`));

