import jwt from "jsonwebtoken";

const authUser = async (req, res, next) => {
  try {
    let token = null;

    // ✅ Standard Authorization header check
    if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    } 
    // ✅ Fallback to custom token header
    else if (req.headers['token'] || req.headers['Token']) {
      token = req.headers['token'] || req.headers['Token'];
    }

    if (!token) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Login again.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id) {
      return res.status(401).json({ success: false, message: 'Invalid token. Login again.' });
    }

    req.user = { id: decoded.id };
    next();
  } catch (error) {
    console.log(error);
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({ success: false, message: "Token expired or invalid. Login again." });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

export default authUser;
