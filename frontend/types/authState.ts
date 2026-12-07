
import { UserProfile } from "./auth"


export interface AuthState {
    user : UserProfile | null ,
    isAuthenticated : boolean 
}
