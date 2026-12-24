import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser"

const app = express();

app.use(cors(
   {
    origin: process.env.CORS_ORIGIN,
    credentials:true
   }
))

app.use(express.json({limit:"16kb"}))
app.use(express.urlencoded({extended:true, limit:"16kb"}))
app.use(express.static("public"))
app.use(cookieParser())

//route import
import userRoute from './routes/user.routes.js'
import { errorHandler } from "./middlewares/errorHandler.middleware.js";
//route decleration
app.use('/api/v1/users',userRoute);
//central error handler
app.use(errorHandler)

export { app }
