import multer from "multer";
import fs from "fs";

// Ensure uploads folder exists
const uploadFolder = "uploads";
if (!fs.existsSync(uploadFolder)) {
  fs.mkdirSync(uploadFolder);
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadFolder);
  },
  filename: function (req, file, cb) {
    // Unique filename
    cb(null, Date.now() + "_" + file.originalname);
  }
});

const upload = multer({ storage });

export default upload;
