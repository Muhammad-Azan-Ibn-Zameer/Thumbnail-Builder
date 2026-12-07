import { createSlice , PayloadAction } from "@reduxjs/toolkit";
import {AuthState} from '@/types/authState'
import { LoginResponse, UserProfile } from '@/types/auth'


const initialState : AuthState = {
    user : null,
    isAuthenticated : false
}

const authSlice = createSlice({
    name : 'auth',
    initialState,
    reducers : {

        login : (state , action: PayloadAction<LoginResponse | null>)=>{
            if (!action.payload) {
                state.user = null;
                state.isAuthenticated = false;
                return;
            }

            const { access_token: _accessToken, ...user } = action.payload;
            state.user = user;
            state.isAuthenticated = true;
        },



        logout : (state) =>{
            state.user = null
            state.isAuthenticated = false
        },


        updateUser : (state , action: PayloadAction<Partial<UserProfile>>) =>{
            if (state.user) {
                Object.assign(state.user, action.payload);
            }
        }
    }

})




export const {login , logout , updateUser } = authSlice.actions
export  default authSlice.reducer
