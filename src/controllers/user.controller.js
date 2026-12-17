import {asyncHandler} from "../utils/asyncHandler.js"
import {ApiError} from "../utils/ApiErrors.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {uploadOnCloudinary} from "../utils/cloudinary.js"
import {User} from "../models/users.model.js"


const registerUser = asyncHandler(async(req,res)=>{
    
    // get user detail from frontend
    // validation - not empty
    // check if user already exist : username,email
    // check for images, check for avatar
    // upload them to cloudinary, avatar
    //create user object -create entry in db
    // remove password and refresh token feild from response
    //check for user creation
    //return res

    const {username,email,fullname,password}=req.body;

    console.log("Email:",email);

    if([username,email,fullname,password].some((field)=>field?.trim()==="")){
        throw new ApiError(400,"all fields are required")
    }

    const existingUser=await User.findOne({
        $or:[{username},{email}]
    })

    if(existingUser){
        console.log(existingUser);
        throw new ApiError(409,"User already exists with same username or email")
    }

    //console.log('\n-----------------------------------\n',req.files,'\n-----------------------------------\n')

    const avatarLocalPath=req.files?.avatar?.[0]?.path;
    const coverImageLocalPath=req.files?.coverimage?.[0]?.path;

    if(!avatarLocalPath){
        throw new ApiError(400,"Avatar file is required")
    }

    const avatar=await uploadOnCloudinary(avatarLocalPath);
    const coverimage=await uploadOnCloudinary(coverImageLocalPath);

    if(!avatar){
        throw new ApiError(500,"Avatar file can not be uploaded")
    }

    const user=await User.create({
        fullname,
        avatar:avatar.secure_url,
        coverimage:coverimage?.secure_url||"",
        email,
        password,
        username:username.toLowerCase()
    })

    const createdUser=await User.findById(user._id).select(
        "-password -refreshToken"
    );

    if(!createdUser){
        throw new ApiError(500,"Something went wrong while  registering user")
    }

    return res.status(201).json(
        new ApiResponse(200,createdUser,"User Registered successfully !")
    );
})

export {registerUser}