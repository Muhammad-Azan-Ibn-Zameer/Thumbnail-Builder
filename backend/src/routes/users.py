from fastapi import APIRouter, Depends , Response , Cookie , Request 
from src.models.models import User
import logging
import jwt
from sqlmodel import select

from src.services.auth_service import AuthService
from ..core.response import ApiResponse
from ..core.exceptions import (ApplicationException , UnauthorizedException)
from ..schemas.users import UserRegistrationRequest,  LoginUserResponse, UserLoginRequest , GoogleLoginIn , ResetPasswordRequest ,UserPublic,EmailVerificationRequest, ResendEmailVerificationRequest

from sqlmodel.ext.asyncio.session import AsyncSession
from ..db.db import get_async_session
from ..core.config import ACCESS_TOKEN_SECRET, REFRESH_TOKEN_SECRET, ALOGRITHEM
from ..core.limter import limiter

from slowapi.util import get_remote_address
from ..core.dependencies import get_current_user
from ..models.models import User


router = APIRouter(prefix="/auth", tags=["Auth"])
logger = logging.getLogger(__name__)

@router.post("/register" , response_model=ApiResponse)
@limiter.limit("5/hour" , key_func=get_remote_address)
async def register_user(request : Request, response: Response, user_data : UserRegistrationRequest , session : AsyncSession = Depends(get_async_session)):
    """
    Register a new user.
    """
    user = await AuthService.register_user(user_data, session)
    return ApiResponse(
            success=True,
            message="User registered successfully. Please check your email for verification.",
            data={} # UserPublic.model_validate(user).model_dump()  this will filter all unnecessary fields and return only the public fields of the user model
        )


@router.post("/verify-email" , response_model=ApiResponse)
@limiter.limit("2/minute", key_func=get_remote_address)
async def verify_email(request: Request, response: Response, verification_data: EmailVerificationRequest, session: AsyncSession = Depends(get_async_session)):
    """
    Verify a user's email using the provided verification token and OTP.
    """
    response = await AuthService.verify_email_verification(verification_data.otp , 
    verification_data.verification_token, session)
    return ApiResponse(
            success=True,
            message=response,
            data={}
        )


@router.post("/login" , response_model=ApiResponse[LoginUserResponse])
@limiter.limit("10/minute", key_func=get_remote_address)
async def login(request: Request, user_data : UserLoginRequest ,  response: Response , session : AsyncSession = Depends(get_async_session)):

    result = await AuthService.login_user(user_data , session)

    response.set_cookie(
        key="access_token", # cookie name            
        value=result['access_token'],  # the JWT string       
        httponly=True, # JS can't read it (document.cookie won't show it)   
        secure=False,  # False = works on HTTP (localhost). True = HTTPS only   
        samesite="lax",
        max_age=60*60*24 #  # cookie lives for 86400 seconds = 1 day     
    )

    response.set_cookie(                                                                                      
            key="refresh_token",                                                                                  
            value=result["refresh_token"],                                                                        
            httponly=True, secure=False, samesite="lax",                                                          
            max_age=60 * 60 * 24 * 7,                                                                             
        )          

    return ApiResponse(                                                                                       
            success=True,                                                                                         
            message="Login successful",                                                                           
            data=LoginUserResponse(
            **UserPublic.model_validate(result["user"]).model_dump() , 
            access_token=result['access_token'])                                        
        )      


@router.post('/resend-email-verification' ,  response_model=ApiResponse)
@limiter.limit("3/hour", key_func=get_remote_address)
async def resend_email_verification(request: Request, response: Response, request_data: ResendEmailVerificationRequest, session: AsyncSession = Depends(get_async_session)):

    result = await AuthService.resend_email_verification(request_data.email , request_data.redirect, session)

    return ApiResponse(
        success=True,                 
        message=result,
        data={},
    )


# async def refresh_access_token(request: Request):
#     refresh_token = request.cookies.get("refresh_token")

#* or
@router.post("/refresh-access-token" , response_model=ApiResponse[dict])
@limiter.limit("10/minute")
async def refresh_access_token(request: Request, response : Response , refresh_token : str | None = Cookie(default=None) , session : AsyncSession = Depends(get_async_session)): #* this parameter tells fast_api to look cookie named refresh_token in the incoming request
# Refresh-token validation failures (missing, expired, invalid, or revoked)
# require the user to log in again, so return INVALID_REFRESH_TOKEN.
# Temporary server or database errors should remain server errors.
    if not refresh_token:
        raise ApplicationException(
            name="INVALID_REFRESH_TOKEN",
            message="Refresh token is missing.",
            statusCode=401,
        )

    try:
        payload = jwt.decode(
        refresh_token,
        REFRESH_TOKEN_SECRET,
        algorithms=[ALOGRITHEM],

        )
    except jwt.ExpiredSignatureError:
        # Token was valid but has expired → user needs to refresh or re-login
            raise UnauthorizedException(name="INVALID_REFRESH_TOKEN" ,message="Refresh token has expired. Please log in again.")
    except jwt.InvalidTokenError:
        # Token is malformed, wrong signature, or tampered with
            raise UnauthorizedException(name="INVALID_REFRESH_TOKEN" , message="Refresh token has expired. Please log in again.")
    
    user_id = payload.get("user_id")
    if user_id is None:
            raise UnauthorizedException(name="INVALID_REFRESH_TOKEN",message="Could not validate credentials")

    user = (await session.exec(select(User).where(User.id == user_id))).first()
  
    if not user or user.refresh_token != refresh_token:
           raise UnauthorizedException(name="INVALID_REFRESH_TOKEN" , message="refresh token has been used or expired")
         
            
    result = await AuthService.refresh_acess_token(user , session)
    print("Result" , result)

    response.set_cookie(
        key="access_token",
        value=result['access_token'], 
        httponly=True,
        secure=False, 
        samesite="lax",
        max_age=60* 60 * 24
    )

    response.set_cookie(                                                                                      
        key="refresh_token",                                                                                  
        value=result["refresh_token"],                                                                        
        httponly=True, secure=False, samesite="lax",                                                          
        max_age=60 * 60 * 24 * 7,                                                                             
        )       

    return ApiResponse(                                                                                       
        success=True,                                                                                         
        message="access token has been generated",                                                                           
        data={'access_token' : result['access_token']}
                      
        )         

    
@router.post('/forgot-password-verfication' , response_model=ApiResponse)
@limiter.limit("3/hour",key_func=get_remote_address)
async def forgot_password_verfication(request: Request, response: Response, request_data: ResendEmailVerificationRequest , session : AsyncSession = Depends(get_async_session)):
 
    result = await AuthService.forgot_password_verfication(request_data.email , request_data.redirect, session)
    
    return ApiResponse(
    success=True,                 
     message=result,
         )

@router.post("/reset-password" , response_model=ApiResponse)
@limiter.limit("3/minute",key_func=get_remote_address)
async def reset_password(request: Request, response: Response, request_data : ResetPasswordRequest, session : AsyncSession = Depends(get_async_session)):
     result  = await AuthService.reset_password(request_data.token , request_data.new_password , session)
     return ApiResponse(
        message=result
     )
          

@router.post("/google-auth" , response_model=ApiResponse[LoginUserResponse])
@limiter.limit("10/minute" , key_func=get_remote_address)
async def google_auth(request: Request, data : GoogleLoginIn , response : Response , session : AsyncSession = Depends(get_async_session)):
    result  = await AuthService.google_auth(data.credential , session)

    response.set_cookie(
        key="access_token",
        value=result['access_token'],
        httponly=False,
        secure=False, 
        samesite="lax",
        max_age=60 * 60 * 24
     )

    response.set_cookie(
        key="refresh_token",
        value=result['refresh_token'],
        httponly=False,
        secure=False, 
        samesite="lax",
        max_age=60 * 60 * 24 * 7,                
          )

    return ApiResponse(
     message="User has been loggedIn successfully",
     data=LoginUserResponse(access_token=result['access_token'] , **UserPublic.model_validate(result['user']).model_dump())  
    )
     

@router.get('/me' , response_model=ApiResponse[UserPublic])
async def me(request : Request , response : Response , curr_user : User =  Depends(get_current_user)):
     
     return ApiResponse(
     message="User is logged in",
     data=UserPublic.model_validate(curr_user).model_dump()
     )


@router.post("/logout", response_model=ApiResponse)
async def logout(
    response: Response,
    request: Request,
    session: AsyncSession = Depends(get_async_session),
):
    current_user : User | None = None
    access_token =  request.cookies.get("access_token")
    refresh_token = request.cookies.get("refresh_token")

    if access_token:
        try:
            access_payload = jwt.decode(
                access_token,
                ACCESS_TOKEN_SECRET,
                algorithms=[ALOGRITHEM],
            )
        except jwt.InvalidTokenError:
            pass
        else:
            user_id = access_payload.get("user_id")
            if user_id is not None:
                current_user : User = (
                    await session.exec(select(User).where(User.id == user_id))
                ).first()

    if current_user is None and refresh_token:
        try:
            refresh_payload = jwt.decode(
                refresh_token,
                REFRESH_TOKEN_SECRET,
                algorithms=[ALOGRITHEM],
            )
        except jwt.InvalidTokenError:
            pass
        else:
            user_id = refresh_payload.get("user_id")
            if user_id is not None:
                refresh_user : User = (
                    await session.exec(select(User).where(User.id == user_id))
                ).first()
                if refresh_user is not None and refresh_user.refresh_token == refresh_token:
                    current_user : User = refresh_user

    if current_user is not None:
        current_user.refresh_token = None
        await session.commit()

    response.delete_cookie(
        key="access_token",
        path="/",
        httponly=True,
        secure=False,
        samesite="lax",
    )
    response.delete_cookie(
        key="refresh_token",
        path="/",
        httponly=True,
        secure=False,
        samesite="lax",
    )

    return ApiResponse(
        message="Logged out successfully.",
        data={},
    )
