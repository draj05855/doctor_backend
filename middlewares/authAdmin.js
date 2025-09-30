import jwt from "jsonwebtoken";

const authAdmin = async (req, res, next) => {
  try {
    // 1. Get the Authorization header
    const authHeader = req.headers["authorization"];
    
    if (!authHeader) {
      return res.status(401).json({ success: false, message: "No Authorization Header Provided" });
    }

    // 2. Extract the token (Remove "Bearer ")
    // authHeader will be in the format: "Bearer <token>"
    const token = authHeader.split(" ")[1]; 

    if (!token) {
      return res.status(401).json({ success: false, message: "Malformed Token" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.adminId = decoded.id;
    next();
  } catch (error) {
    // This catches expired/invalid JWT signature errors
    return res.status(401).json({ success: false, message: "Invalid Token" });
  }
};

export default authAdmin;