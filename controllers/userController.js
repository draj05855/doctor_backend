import validator from "validator";
import bcrypt from "bcrypt";
import userModel from "../models/userModel.js";
import jwt from "jsonwebtoken";
import { v2 as cloudinary } from "cloudinary";
import doctorModel from "../models/doctorModel.js";
import appointmentModel from "../models/appointmentModel.js";
import razorpay from "razorpay";

// ================= REGISTER =================
const registerUser = async (req, res) => {
  try {
    const { name, email, password, phone, dob, gender, address } = req.body;
    const imageFile = req.file;

    // Required fields check
    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ success: false, message: "Missing Details" });
    }

    if (!validator.isEmail(email)) {
      return res
        .status(400)
        .json({ success: false, message: "Enter a valid email" });
    }

    if (password.length < 8) {
      return res
        .status(400)
        .json({ success: false, message: "Password too short" });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Image upload to cloudinary if exists
    let imageUrl = null;
    if (imageFile) {
      const uploadResult = await cloudinary.uploader.upload(imageFile.path, {
        resource_type: "image",
      });
      imageUrl = uploadResult.secure_url;
    }

    // Parse address if sent as string
    let parsedAddress = { line1: "", line2: "" };
    if (address) {
      parsedAddress =
        typeof address === "string" ? JSON.parse(address) : address;
    }

    // Create user object
    const newUser = new userModel({
      name,
      email,
      password: hashedPassword,
      phone: phone || 0,
      dob: dob || "Not Selected",
      gender: gender || "Not Selected",
      address: parsedAddress,
      image: imageUrl,
    });

    const savedUser = await newUser.save();

    // JWT token
    const token = jwt.sign({ id: savedUser._id }, process.env.JWT_SECRET);

    res.status(201).json({ success: true, token, user: savedUser });
  } catch (error) {
    console.error("Register Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ================= LOGIN =================
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await userModel.findOne({ email });

    if (!user) {
      return res
        .status(400)
        .json({ success: false, message: "User does not exist" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (isMatch) {
      const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);
      res.json({ success: true, token, user });
    } else {
      res.status(400).json({ success: false, message: "Invalid Credentials" });
    }
  } catch (error) {
    console.error("Login Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ================= GET PROFILE =================
const getProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const userData = await userModel
      .findById(userId)
      .select("-password")
      .lean();

    if (!userData) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // Ensure image always exists
    if (!userData.image) {
      userData.image = null;
    }

    res.json({ success: true, userData });
  } catch (error) {
    console.error("GetProfile Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ================= UPDATE PROFILE =================
const updatedProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, phone, address, dob, gender } = req.body;
    const imageFile = req.file;

    if (!name || !phone || !address || !dob || !gender) {
      return res.status(400).json({ success: false, message: "Data Missing" });
    }

    // Parse address
    let parsedAddress = address;
    if (typeof address === "string") {
      try {
        parsedAddress = JSON.parse(address);
      } catch {
        parsedAddress = { line1: "", line2: "" };
      }
    }

    const updatedData = { name, phone, address: parsedAddress, dob, gender };

    // Upload image if exists
    if (imageFile) {
      const imageUpload = await cloudinary.uploader.upload(imageFile.path, {
        resource_type: "image",
      });
      updatedData.image = imageUpload.secure_url;
    }

    const user = await userModel
      .findByIdAndUpdate(userId, updatedData, { new: true })
      .select("-password");

    res.json({ success: true, message: "Profile Updated", user });
  } catch (error) {
    console.error("UpdateProfile Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ================= BOOK APPOINTMENT =================
const bookAppointment = async (req, res) => {
  try {
    // Use authenticated user id from middleware (do NOT trust client-provided userId)
    const userId = req.user && req.user.id;
    const { docId, slotDate, slotTime } = req.body;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    if (!docId || !slotDate || !slotTime) {
      return res
        .status(400)
        .json({ success: false, message: "Missing booking details" });
    }

    const docData = await doctorModel.findById(docId).select("-password");
    if (!docData) {
      return res
        .status(404)
        .json({ success: false, message: "Doctor not found" });
    }

    if (!docData.available) {
      return res
        .status(400)
        .json({ success: false, message: "Doctor is not Available" });
    }

    // Ensure slots_booked is an object
    const slots_booked = docData.slots_booked
      ? { ...docData.slots_booked }
      : {};

    // checking for slot availability
    if (slots_booked[slotDate]) {
      if (slots_booked[slotDate].includes(slotTime)) {
        return res
          .status(400)
          .json({ success: false, message: "Slot Not available" });
      } else {
        slots_booked[slotDate].push(slotTime);
      }
    } else {
      slots_booked[slotDate] = [slotTime];
    }

    const userData = await userModel.findById(userId).select("-password");
    if (!userData) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // convert docData to plain object and remove slots_booked before storing in appointment
    const docObj = docData.toObject ? docData.toObject() : { ...docData };
    if (docObj.slots_booked) delete docObj.slots_booked;

    const appointmentData = {
      userId,
      docId,
      userData,
      docData: docObj,
      amount: docData.fees || 0,
      slotTime,
      slotDate,
      date: Date.now(),
    };

    const newAppointment = new appointmentModel(appointmentData);
    await newAppointment.save();

    // save new slot data in doctor's data
    await doctorModel.findByIdAndUpdate(docId, { slots_booked }, { new: true });

    res.json({ success: true, message: "Appointment Booked" });
  } catch (error) {
    console.error("BookAppointment Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

//api to get user appointment for frontend  my-appointment page
const listAppointment = async (req, res) => {
  try {
    const userId = req.user.id; // authUser middleware se aata hai
    const appointments = await appointmentModel
      .find({ userId })
      .sort({ date: -1 });

    res.json({ success: true, appointments });
  } catch (error) {
    console.error("ListAppointment Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

//Api to cancle appointment
const cancelAppointment = async (req, res) => {
  try {
    const userId = req.user.id;
    const { appointmentId } = req.body;

    const appointmentData = await appointmentModel.findById(appointmentId);
    //verify appointment user
    if (appointmentData.userId !== userId) {
      return res.json({
        success: false,
        message: "You are not authorized to cancel this appointment",
      });
    }

    await appointmentModel.findByIdAndUpdate(appointmentId, {
      cancelled: true,
    });

    // relesing doctor slot

    const { docId, slotDate, slotTime } = appointmentData;

    const doctorData = await doctorModel.findById(docId);

    let slots_booked = doctorData.slots_booked;

    slots_booked[slotDate] = slots_booked[slotDate].filter(
      (e) => e !== slotTime
    );

    await doctorModel.findByIdAndUpdate(docId, { slots_booked });

    res.json({ success: true, message: "Appointment Cancelled" });
  } catch (error) {
    console.error("ListAppointment Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const razorpayInstance = new razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// Api to make payment of appointment using razor pay

const paymentRazorpay = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    const appointmentData = await appointmentModel.findById(appointmentId);

    if (!appointmentData || appointmentData.cancelled) {
      return res.json({
        success: false,
        message: "Appointment Cancelled or not found",
      });
    }

    // creating option for razor pay payments
    const options = {
      amount: appointmentData.amount * 100,
      currency: process.env.CURRENCY,
      receipt: appointmentId,
    };

    // creation of an order
    const order = await razorpayInstance.orders.create(options);

    res.json({ success: true, order });
  } catch (error) {
    console.error("ListAppointment Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// api to verify the payment of razor pay
const verifyRazorpay = async (req,res) =>{
  try{
    const {razorpay_order_id} = req.body
    const orderInfo = await razorpayInstance.orders.fetch(razorpay_order_id)
    // console.log(orderInfo)
    if(orderInfo.status === 'paid'){
      await appointmentModel.findByIdAndUpdate(orderInfo.receipt,{payment:true})
      res.json({success:true,message:"Payment Succesfull"})
    }else{
      res.json({success:true,message:"Payment Failed"})
    }
  }catch(error){
    console.error("ListAppointment Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

export {
  registerUser,
  loginUser,
  getProfile,
  updatedProfile,
  bookAppointment,
  listAppointment,
  cancelAppointment,
  paymentRazorpay,
  verifyRazorpay,
};
