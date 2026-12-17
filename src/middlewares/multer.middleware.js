import multer from "multer";

const storage =multer.diskStorage({
    destination:function(req,file,cb){
        cb(null,"./public/temp")
    },
    filename: function (req,file,cb){
        const uniqueSuffix=Date.now()+'-'+Math.round(Math.random()*1E9) //for saving two files with same name but different user related
        cb(null, file.fieldname +'-'+uniqueSuffix)
    }
})

export const upload=multer({
    storage,
    limits: {
        fileSize: 10*1024*1024 //10 MB
    }
})
