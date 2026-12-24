import {asyncHandler} from "../utils/asyncHandler.js"
import {ApiError} from "../utils/ApiErrors.js"
import {ApiResponse} from "../utils/ApiResponse.js"
import {deleteFromCloudinary, uploadOnCloudinary} from "../utils/cloudinary.js"
import {User} from "../models/users.model.js"
import jwt  from "jsonwebtoken"
import mongoose from "mongoose"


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

    // console.log("Email:",email);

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
                refreshToken:1 //removes field from doc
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

const changeCurrentPassword=asyncHandler(async(req,res)=>{
    const {oldPassword,newPassword}=req.body;

    const userId=req.user?._id;
    const user= await User.findById(userId);

    const isValid=await user.isPasswordCorrect(oldPassword);
    if(!isValid){
        throw new ApiError(400,"Invalid Old Password");
    }

    user.password=newPassword
    await user.save({validateBeforeSave:false})

    return res
    .status(200)
    .json(new ApiResponse(200,{},"Password Changed Successfully"))
})

const getCurrentUser=asyncHandler(async(req,res)=>{
    return res
    .status(200)
    .json(
        new ApiResponse(200,req.user,"User fetched successfully")
    )
});

const updateAccountDetails=asyncHandler(async(req,res)=>{
    const {fullname,email}=req.body
    
    if(!fullname || !email){
        throw new ApiError(400,"All fields are required");
    }

    const user= await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set:{fullname,email}
        },
        {
            new:true
        }
    ).select("-password -refreshToken")

    return res.status(200).json(new ApiResponse(200,user,"Account Updated successful!"))
})

const updateUserAvatar=asyncHandler(async(req, res)=>{
    
    const avatarLoacalPath=req.file?.path;

    if(!avatarLoacalPath){
        throw new ApiError(400,"can not find new avatar file!")
    }

    const avatar=await uploadOnCloudinary(avatarLoacalPath);
    if (!avatar?.secure_url) {
        throw new ApiError(500, "Error while uploading avatar!");
    }

   const oldAvatarUrl= req.user?.avatar;
   const user = await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set: {
                avatar: avatar.secure_url
            }
        },
        {
            new: true
        }
    ).select("-password -refreshToken");

    const oldAvatarPublicId=oldAvatarUrl?.split('/upload/')[1]?.replace(/^v\d+\//,"")?.replace(/\.[^/.]+$/,"")  //extracting the public_id of image

    if (oldAvatarPublicId) await deleteFromCloudinary(oldAvatarPublicId);

    return res
    .status(200)
    .json(
        new ApiResponse(
            200,
            user,
            "Avatar file updated successfully"
        )
    )

});

const updateUserCover=asyncHandler(async(req, res)=>{
    
    const coverLoacalPath=req.file?.path;

    if(!coverLoacalPath){
        throw new ApiError(400,"can not find new avatar file!")
    }

    const cover=await uploadOnCloudinary(coverLoacalPath);
    if (!cover?.secure_url) {
        throw new ApiError(500, "Error while uploading Cover!");
    }

   const oldCoverImageUrl=req.user?.coverimage;

   const user = await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set: {
                coverimage: cover.secure_url
            }
        },
        {
            new: true
        }
    ).select("-password -refreshToken");

    const coverImagePublicId=oldCoverImageUrl?.split('/upload/')[1]?.replace(/^v\d+\//,"")?.replace(/\.[^./]+$/,"")
    //it can be possible ki phle cover image ho hi na
    if(coverImagePublicId){
        await deleteFromCloudinary(coverImagePublicId);
    }
    return res
    .status(200)
    .json(
        new ApiResponse(
            200,
            user,
            "Cover file updated successfully"
        )
    )

});

const getUserChannelProfile= asyncHandler(async(req,res)=>{
    const {username}=req.params;
    if(!username?.trim()){
        throw new ApiError(400,"Username is missing")
    }

    const channel= await User.aggregate([
        {
            $match:{username:username?.trim().toLowerCase()}
        },
        {
            $lookup:{
                from:"subscriptions",
                localField:"_id",
                foreignField:"channel",
                as:"subscribers"
            }
        },
        {
            $lookup:{
                from:"subscriptions",
                localField:"_id",
                foreignField:"subscriber",
                as:"subscribedTo"
            }
        },
        {
            $addFields:{
                subscribersCount:{
                    $size:"$subscribers"
                },
                subscribedChannelCount:{
                    $size:"$subscribedTo"
                },
                isSubscribed:{
                    $in:[
                        req.user?._id,
                        "$subscribers.subscriber"
                    ]
                }
            }
        },
        {
            $project:{
                fullname:1,
                username:1,
                email:1,
                subscribersCount:1,
                subscribedChannelCount:1,
                isSubscribed:1,
                avatar:1,
                coverimage:1
            }
        }
    ])

    if(!channel?.length){
        throw new ApiError(404,"Channel Not found")
    }

    return res
    .status(200)
    .json(
        new ApiResponse(200,channel[0],"User channel fetched successfully")
    )
});

const getWatchHistory= asyncHandler(async(req,res)=>{
    const user = await User.aggregate([
        {
            $match:{
                _id:new mongoose.Types.ObjectId(req.user?._id)
            }
        },
        {
            $lookup:{
                from:"videos",
                localField:"watchHistory",
                foreignField:"_id",
                as : "watchHistory",
                pipeline:[
                    {
                        $lookup:{
                            from:"users",
                            localField:"owner",
                            foreignField:"_id",
                            as :"owner",
                            pipeline:[
                                {
                                    $project:{
                                        fullname:1,
                                        username:1,
                                        avatar:1
                                    }
                                }
                            ]
                        }
                    },
                    {
                        // to get object not array directly (for frontend dev)
                        $addFields:{
                            owner:{
                                $first:"$owner"
                            }
                        }
                    }
                ]
            }
        }
    ])

    if (!user.length) {
        throw new ApiError(404, "User not found");
    }
        
    return res.status(200)
    .json(
        new ApiResponse(200,user[0].watchHistory,"Watch History fetched successfully")
    )
})

export {
    registerUser,
    loginUser,
    logoutUser,
    refreshAccessToken,
    changeCurrentPassword,
    getCurrentUser,
    updateAccountDetails,
    updateUserAvatar,
    updateUserCover,
    getUserChannelProfile,
    getWatchHistory
}