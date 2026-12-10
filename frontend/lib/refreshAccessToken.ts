
import {logout} from '@/redux/reducers/authReducer'
import { store } from "@/redux/store/store";
import {createRateLimitError} from './rateLimit'
import {RefreshResult} from '@/types/stateTypes'

const REFRESH_ACCESS_TOKEN_URL = "/api/v1/auth/refresh-access-token";



//* This function is used to generate new access token using refresh when user access token got expired

let refreshPromise : Promise<RefreshResult> | null =  null

export function refreshAccessToken(): Promise<RefreshResult> {

  //* if refresh token call is already in progress, then return the same promise if any other request comes
  //* this way we avoid multiple refresh token calls at the same time
  if (refreshPromise) return refreshPromise

  //* storing the promise in a variable so that we can return the same promise if any other request comes
  refreshPromise = (async () : Promise<RefreshResult> => {

  try {
    
     const refreshRequest = await fetch(REFRESH_ACCESS_TOKEN_URL, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
        })


        //* if refresh token is valid then we generate new access token and send it to backend the
        if (refreshRequest.ok) return "refreshed"

        //* for rate limit error only
        if (refreshRequest.status === 429) {
            throw createRateLimitError(refreshRequest);
        }

        //* In case if refreshRequest.json() do not get parse through error so in that case
        //* we store null in errorData variable
        const errorData = await refreshRequest.json().catch(()=> null)

        //* if refresh token is also expired then we return expired which logout user and send them to login page
        if (!refreshRequest.ok && refreshRequest.status == 401 && 
            ["INVALID_REFRESH_TOKEN", "MISSING_REFRESH_TOKEN"].includes(errorData?.name)) 
            { return 'expired' }

     
        //* for other unhandled errors
        console.log("no condition runs " , errorData?.name )
        throw new Error(errorData?.message ?? "Request Failed")

      }  finally {

        refreshPromise = null

      }
          
  })()

  return refreshPromise

    
}


//* if access and refresh token expires this function logout user and send to login
export async function endSession() {
  store.dispatch(logout());

  try {
    const response = await fetch("/api/v1/auth/logout", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
    });

    if (!response.ok) {
      console.error("Backend could not clear the session cookies.");
    }
  } catch (error) {
    console.error("Could not reach the logout endpoint:", error);
  }

const returnTo = `${window.location.pathname}${window.location.search}`;
console.log("User Current page" , returnTo)
const loginUrl = new URL("/login", window.location.origin);


loginUrl.searchParams.set("reason","session-expired");
loginUrl.searchParams.set("redirect", returnTo);

window.location.replace(`${loginUrl.pathname}${loginUrl.search}`);
}




// try {
 
//         const refreshRequest = await fetch(REFRESH_ACCESS_TOKEN_URL, {
//             method: "POST",
//             credentials: "include",
//             cache: "no-store",
//         })

//         console.log("REPONSE RECEIVED FROM  REFRESH ACCESS TOKEN FRONTEND  : " , refreshRequest)

//         //* if refresh token is valid then we generate new access token and send it to backend
//          if (refreshRequest.ok) return "refreshed"

//         //* if refresh token is also expired then we logout user and send them to login page
//         if (!refreshRequest.ok && refreshRequest.status == 401) { 
//           const errorData =  await refreshRequest.json();

//           if(errorData.name == 'INVALID_REFRESH_TOKEN'){
//             return 'expired'
//           }else{
//             throw new Error(errorData.message ?? "Request failed"); // This message is displayed by the frontend.
//           }

//         }

//         //* for rate limit error only
//         if (refreshRequest.status === 429) {
//             throw createRateLimitError(refreshRequest);
//         }
          
//         //* for other unhandled errors
//           const errorData = await refreshRequest.json()
//           throw new Error(errorData.message ?? "Request Failed")
          

        
//     } catch (error) {
//           // 5xx responses and other temporary failures don't log the user out.
//         throw error instanceof Error ? error : new Error(String(error));

//     }