import mongoose,{Schema} from "mongoose";
import mongooseAggregatePaginate from "mongoose-aggregate-paginate-v2";

const commentSchema= new Schema({
    content:{
        type:String,
        required:true
    },
    video:{
        type:Schema.Types.ObjectId,
        ref:"Video"
    },
    owner:{
        type:Schema.Types.ObjectId,
        ref:"User"
    }
},
{timestamps:true})

//mongoose middleware hook
commentSchema.plugin(mongooseAggregatePaginate) // for pagination

export const Comment=mongoose.model("comment",commentSchema)