import {asyncHandler} from "../utils/asyncHandler.js"
import {ApiError} from "../utils/ApiErrors.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {uploadOnCloudinary} from "../utils/cloudinary.js"
import {User} from "../models/users.model.js"
import jwt  from "jsonwebtoken"


const generateAccessAndRefreshTokens = async(userId) => {
    try {
        const user = await User.findById(userId);

        if (!user) {
            throw new Error("User not found in database");
        }

        const accessToken = user.generateAccessToken();

        const refreshToken = user.generateRefreshToken();

        user.refreshToken = refreshToken;

        await user.save({ validateBeforeSave: false });

        return { accessToken, refreshToken };

    } catch(err) {
        console.error("ORIGINAL TOKEN ERROR:", err);
        throw new ApiError(
            500,
            "Something went wrong while generating refresh and access tokens"
        );
    }
};

const options ={
    httpOnly:true,
    secure: true
}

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

const loginUser= asyncHandler(async(req,res)=>{
    //req body -> data
    // check user exists : username or email
    //find user
    //check password
    // access and refresh token generate
    //send in cookies (secure)
    // send response

    const {username,email,password}=req.body;

   if(!username && !email){
    throw new ApiError(
        400,
        "Username or email is required"
    )
}

if(!password){
    throw new ApiError(400,"Password is required")
}

    const user= await User.findOne({
        $or:[{username},{email}]
    })

    if(!user){
        throw new ApiError(404,"User not found");
    }

    const isValidPassword=await user.isPasswordCorrect(password);

    if(!isValidPassword){
        throw new ApiError(401,"Password not correct ");
    }

    const {accessToken,refreshToken}=await generateAccessAndRefreshTokens(user._id);

    const loggedInUser= await User.findById(user._id).select(
        "-password -refreshToken"
    )

    return res
    .status(200)
    .cookie("accessToken",accessToken,options)
    .cookie("refreshToken",refreshToken,options)
    .json(
        new ApiResponse(
            200,
            {
                user:loggedInUser,accessToken,refreshToken
            },
            "User logged in successfully"
        )
    )
})

const logoutUser=asyncHandler(async(req,res)=>{
    await User.findByIdAndUpdate(
        req.user._id,
        {
            $unset:{
                refreshToken:1
            }
        }
    )

    return res.status(200).
    clearCookie("accessToken",options).
    clearCookie("refreshToken",options).
    json(
        new ApiResponse(200,{},"User Logged Out")
    )


})

const refreshAccessToken= asyncHandler(async(req,res)=>{
    const incomingRefreshToken= req.cookies?.refreshToken||req.body.refreshToken;
    if(!incomingRefreshToken){
        throw new ApiError(401,"Unauthorized access");
    }
    const decodedToken=jwt.verify(incomingRefreshToken,process.env.REFRESH_TOKEN_SECRET);

    const userId=decodedToken?._id;

    if(!userId){
        throw new ApiError(404,"User not found , Invalid refresh Token !");
    }

    const user= await User.findById(userId);

    if(incomingRefreshToken!==user?.refreshToken){
        throw new ApiError(401,"Invalid refresh Token !");
    }

    const {
        accessToken,
        refreshToken: newRefreshToken
    }= await generateAccessAndRefreshTokens(user._id);

    return res
    .status(200)
    .cookie("accessToken",accessToken,options)
    .cookie("refreshToken",newRefreshToken,options)
    .json(
        new ApiResponse(200,{accessToken,refreshToken:newRefreshToken},"Access token refreshed !")
    )
});


export {
    registerUser,
    loginUser,
    logoutUser,
    refreshAccessToken
}