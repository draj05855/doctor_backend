// adminController.js

import validator from "validator"
import bycrypt from "bcrypt"
import  { v2 as cloudinary } from "cloudinary"
import doctorModel from "../models/doctorModel.js"
import jwt from "jsonwebtoken"
import appointmentModel from "../models/appointmentModel.js"
import userModel from "../models/userModel.js"


//API for adding Doctors
const addDoctor = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      speciality,
      degree,
      experience,
      about,
      fees,
      address,
    } = req.body;
    const imageFile = req.file

     //checking for all data to add doctors
    if (!name || !email || !password || !speciality || !degree || !experience || !about|| !fees || !address ||  !req.file) {
      return res.status(400).json({ success: false, message: "Missing required details." });
    }

    // validating email format
    if(!validator.isEmail(email)){
      return res.json({success: false, message:"Please enter a valid email address."})
    }

    // validating strong password
    if(password.length < 8){
      return res.json({success: false, message:"Password must be at least 8 characters long."})
    }
    
    // 🛑 FIX 1: Check if a doctor with this email already exists (Prevents MongoDB Duplicate Key Error)
    const doctorExists = await doctorModel.findOne({ email });
    if (doctorExists) {
      return res.status(409).json({ success: false, message: "A doctor with this email already exists." });
    }

    // 🛑 FIX 2: Ensure fees is a valid number (Schema requires Number type)
    const numericFees = parseInt(fees); 
    if (isNaN(numericFees) || numericFees <= 0) {
        return res.status(400).json({ success: false, message: "Fees must be a valid positive number." });
    }

    // hashing doctor password
    const salt = await bycrypt.genSalt(10)
    const hashedpassword = await bycrypt.hash(password,salt)

    //uplaod image to cloudinary
    const imageUpload = await cloudinary.uploader.upload(imageFile.path, {resource_type:"image"})
    const imageUrl = imageUpload.secure_url

    const doctorData ={
      name,
      email,
      image:imageUrl,
      password:hashedpassword,
      speciality,
      degree,
      experience,
      about,
      fees: numericFees, // Use the parsed number
      address:JSON.parse(address),
      date:Date.now()
    }
    
    const newDoctor = new doctorModel(doctorData)
    await newDoctor.save() // 🛑 If this fails now, the error will be caught below

    res.status(201).json({success:true,message:"Doctor Added Successfully"}) // Use 201 Created status

  } catch (error) {
    console.log("Database Save/Server Error:", error); // Improved logging
    
    // Send a 500 status code for server/database errors
    res.status(500).json({success:false,message:`Failed to add doctor: ${error.message}`});
  }
};

//APi for login admin

const loginAdmin = async(req,res) =>{
  try{

    const {email,password} = req.body

    if(email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD){
      // 🛑 OPTIONAL Improvement: Use a better ID for JWT payload (though original works)
      const token = jwt.sign(email+password, process.env.JWT_SECRET) 
      res.json({success:true,token})
    }else{
      res.json({success:false,message:"Invalid credentials"})
    }

  }catch (error){
    console.log(error)
    res.json({success:false,message:error.message})
  }
}

//Api to get all doctors list for admin pannel 
const allDoctors = async(req,res) =>{
  try{
    const doctors = await doctorModel.find({}).select('-password')
    res.json({success:true,doctors})
  }catch(error){
    console.log(error)
    res.json({success:false,message:error.message})
  }
}


const appointmentsAdmin = async (req, res) => {
  try {
    const appointments = await appointmentModel
      .find({})
      .populate("userId", "name dob") // user ka name & dob
      .populate("docId", "name");    // doctor ka name

    res.json({ success: true, appointments });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

//api for appointment cancellation
const appointmentCancel = async (req, res) => {
  try {
    
    const { appointmentId } = req.body;

    const appointmentData = await appointmentModel.findById(appointmentId);
    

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

//Api to get dashboard data for admin pannel

const adminDashboard = async (req,res) =>{
  try{
    const doctors = await doctorModel.find({})
    const user = await userModel.find({})
    const appointments = await appointmentModel.find({})

    const dashData = {
      doctors: doctors.length,
      appointments:appointments.length,
      patients: user.length,
      latestAppointments: appointments.reverse().slice(0,5)
    }
    res.json({success:true,dashData})
  }catch(error){
    console.error("ListAppointment Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

export { addDoctor, loginAdmin, allDoctors, appointmentsAdmin, appointmentCancel, adminDashboard };