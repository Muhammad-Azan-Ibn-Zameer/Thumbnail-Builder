import { useMutation , useQuery } from "@tanstack/react-query";
import {
  EmailVerificationPayload,
  ForgotPasswordFormData,
  LoginFormData,
  LoginResponse,
  ResendEmailVerificationPayload,
  ResetPasswordPayload,
  SignupFormData,
  GoogleAuthPayload
} from "@/types/auth";
import { SignupUser , me , LoginUser, ResendVerificationEmail, forgotPassword, resetPassword, logoutUser, EmailVerification, googleAuth} from "@/lib/auth/auth";


export function useGoogleAuth(){
    return useMutation<LoginResponse , Error , GoogleAuthPayload>({
        mutationFn: (data :  GoogleAuthPayload) => googleAuth(data)
    })
}
export function useSignupUser(){
    return useMutation({
        mutationFn : (data: SignupFormData) => SignupUser(data)
    })
}


export function useLoginUser(){
    return useMutation<LoginResponse, Error , LoginFormData>({
        mutationFn : (data: LoginFormData) => LoginUser(data)
        
    })
}



export function useEmailVerification(){
    return useMutation({
        mutationFn : (payload: EmailVerificationPayload) => EmailVerification(payload)
    })
}  

export function useResendVerificationEmail(){
    return useMutation({
        mutationFn : (payload: ResendEmailVerificationPayload) => ResendVerificationEmail(payload)
    })
}   


export function useForgotPassword(){
    return useMutation({
        mutationFn : (data: ForgotPasswordFormData) => forgotPassword(data)
    })

}
    
export function useResetPassword(){
    return useMutation({
        mutationFn : (data: ResetPasswordPayload) => resetPassword(data)
    })
}


export function useMe(enabled = true){
    return useQuery({
        queryKey : ["me"],
        queryFn : me,
        enabled,
        retry: false,
    })
}
export function useLogoutUser(){
    return useMutation({
        mutationFn : () => logoutUser()
    })
}


// In useMutation<LoginResponse, Error, LoginFormData>, the three types describe:

// LoginResponse — what the mutation returns when it succeeds.
// Error — the error type if it fails.
// LoginFormData — the input you pass to mutate or mutateAsync.
