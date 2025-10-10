import doctorModel from "../models/doctorModel.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import appointmentModel from "../models/appointmentModel.js";
import mongoose from "mongoose";

// Change availability
const changeAvailability = async (req, res) => {
  try {
    const { docId } = req.body;
    const docData = await doctorModel.findById(docId);
    await doctorModel.findByIdAndUpdate(docId, {
      available: !docData.available,
    });
    res.json({ success: true, message: "Availability Changed" });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Doctor list
const doctorList = async (req, res) => {
  try {
    const doctors = await doctorModel.find({}).select(["-password", "-email"]);
    res.json({ success: true, doctors });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Login doctor
const loginDoctor = async (req, res) => {
  try {
    const { email, password } = req.body;
    const doctor = await doctorModel.findOne({ email });
    if (!doctor)
      return res.json({ success: false, message: "Invalid credentials" });

    const isMatch = await bcrypt.compare(password, doctor.password);
    if (isMatch) {
      const token = jwt.sign({ id: doctor._id }, process.env.JWT_SECRET);
      res.json({ success: true, token });
    } else {
      res.json({ success: false, message: "Invalid credentials" });
    }
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Get appointments for doctor
const appointmentsDoctor = async (req, res) => {
  try {
    const docId = req.user.id; // token se id
    const appointments = await appointmentModel.find({ docId });
    res.json({ success: true, appointments });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Mark appointment as completed
const appoinmentComplete = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    const docId = req.user.id;

    const appointmentData = await appointmentModel.findById(appointmentId);

    if (appointmentData && appointmentData.docId.toString() === docId) {
      await appointmentModel.findByIdAndUpdate(
        appointmentId,
        { isCompleted: true },
        { new: true }
      );
      return res.json({ success: true, message: "Appointment Completed" });
    } else {
      return res.json({ success: false, message: "Mark Failed" });
    }
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Cancel appointment
const appoinmentCancel = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    const docId = req.user.id;
    const appointmentData = await appointmentModel.findById(appointmentId);

    if (appointmentData && appointmentData.docId.toString() === docId) {
      await appointmentModel.findByIdAndUpdate(
        appointmentId,
        { cancelled: true },
        { new: true }
      );
      return res.json({ success: true, message: "Appointment Cancelled" });
    } else {
      return res.json({ success: false, message: "Cancellation Failed" });
    }
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Api to get dashboard data for doctor pannel
const doctorDashboard = async (req, res) => {
  try {
    const docId = req.user.id;
    if (!docId)
      return res
        .status(400)
        .json({ success: false, message: "Doctor ID not found from token" });

    // ⚡ Use docId as string because schema defines it as String
    const appointments = await appointmentModel.find({ docId });

    let earning = 0;
    appointments.forEach((item) => {
      if (item.isCompleted || item.payment) earning += item.amount;
    });

    let patients = [];
    appointments.forEach((item) => {
      if (!patients.includes(item.userId)) patients.push(item.userId);
    });

    const dashData = {
      earning,
      appointment: appointments.length,
      patient: patients.length,
      latestAppointments: [...appointments].reverse().slice(0, 5),
    };

    console.log("Dashboard Data:", dashData);

    res.json({ success: true, dashData });
  } catch (error) {
    console.log("Error in doctorDashboard:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// Api to get doctoer profile for doctor pannel
const doctorProfile = async (req, res) => {
  try {
    const docId = req.user.id;
    const profileData = await doctorModel.findById(docId).select("-password");

    res.json({ success: true, profileData });
  } catch (error) {
    console.log("Error in doctorDashboard:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

//api to update doctor profile data from doctor pannel

const updateDoctorProfile = async (req, res) => {
  try {
    const { docId, fees, address, available, about, name, degree } = req.body;
    const updateData = { fees, address, available, about, name, degree };
    
    // Remove undefined fields (optional but cleaner)
    Object.keys(updateData).forEach(
      (key) => updateData[key] === undefined && delete updateData[key]
    );

    await doctorModel.findByIdAndUpdate(docId, updateData, { new: true });

    const updatedProfile = await doctorModel.findById(docId).select("-password");

    res.json({ success: true, message: "Profile Updated", profileData: updatedProfile });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};


export {
  changeAvailability,
  doctorList,
  loginDoctor,
  appointmentsDoctor,
  appoinmentComplete,
  appoinmentCancel,
  doctorDashboard,
  doctorProfile,
  updateDoctorProfile,
};
