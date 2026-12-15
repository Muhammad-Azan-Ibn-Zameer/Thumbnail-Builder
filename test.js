
// async function refreshAccessToken(): Promise<boolean> {

//     if (!refreshRequest) {
//         refreshRequest = fetch(REFRESH_ACCESS_TOKEN_URL, {
//             method: "POST",
//             credentials: "include",
//             cache: "no-store",
//         })
//         .then((response) => response.ok)
//         .finally(() => {
//                 refreshRequest = null;
//             });
//     }

//     return refreshRequest;
// }

// agy --conversation=f44c9150-17d6-41dd-8cf3-3caa0ca6a79c



console.log(Object.fromEntries([["a", 1], ["b", 2], ["c", 3]]))


let promise = null
async function fetch_data(){
    console.log(promise , "before")
    if(promise) return promise
   promise = (async ()=>{
    try {
           setTimeout(() => {
        console.log("fetching data")
        return "123"
    },4000)
    
    } catch (error) {
        console.assert.length(error)
    }finally{
        promise = null
    }
  
    
   })()

     console.log(promise , "after")
   return promise
}


console.log(fetch_data())









// The flow is:

// Before calling the API, the frontend creates a key and saves it, with the request data, in sessionStorage.
// The backend records the key before starting the work.
// If the user refreshes, the frontend sends the same key again.
// The backend returns the saved result if it's finished, or says "still processing". It doesn't start over.