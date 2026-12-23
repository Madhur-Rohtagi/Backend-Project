import {v2 as cloudinary} from "cloudinary"
import fs from "fs"
import { asyncHandler } from "./asyncHandler";
import { ApiError } from "./ApiErrors";


// Configuration
cloudinary.config({ 
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME, 
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const uploadOnCloudinary=async (localFilePath)=>{
    try{
        if(!localFilePath) return null;

        // Upload an file
        const uploadResult = await cloudinary.uploader
        .upload(
           localFilePath,
           {
            resource_type: "auto"
           }
        )
        //file successfully uploaded !
        console.log("File uploaded : ",uploadResult.secure_url);
        fs.unlinkSync(localFilePath);
        return uploadResult;

    }catch(error){
        fs.unlinkSync(localFilePath);
        console.log("Cloudinary upload error : ",error);
        return null;
     }
}

const deleteFromCloudinary=async (publicId)=>{
    try {
        if(!publicId){
            throw new ApiError(400,"Public Id not provided")
        }

        const result = await cloudinary.uploader.destroy(publicId,{resource_type:"image"})
        if(result.result !== "ok"){
            throw new ApiError(500,"Image deletion failed !")
        }

        console.log("Image deleted successfully ");
        return result;

    } catch (error) {
        console.log("ERROR : ",error);
        throw error;
    }
}

export 
{
    uploadOnCloudinary,
    deleteFromCloudinary
}

