module Lab exposing (Action(..), Feedback(..), Model, Output, Request, State(..), canRun, init, receive, start)

import Json.Decode as Decode
import Race exposing (Race)


type Action
    = Submit String
    | Preset String


type alias Output =
    { code : Int, stdout : String, stderr : String }


type Feedback
    = Summary
    | Instructions
    | Completed String Output
    | Problem String


type State
    = Ready Feedback
    | Running Int String Race


type alias Model =
    { race : Race
    , state : State
    , serial : Int
    , atomic : Bool
    , lua : Bool
    }


init : Bool -> Bool -> Model
init atomic lua =
    { race = Race.empty, state = Ready Summary, serial = 0, atomic = atomic, lua = lua }


canRun : Model -> Bool
canRun model =
    case model.state of
        Running _ _ _ ->
            False

        Ready _ ->
            True


type alias Request =
    { id : Int, writes : Int, reset : Bool, args : List String }


validName : String -> Bool
validName name =
    String.length name <= 32 && String.all (\c -> Char.isAlphaNum c || c == '_' || c == '-') name


validate : List String -> Result String (List String)
validate args =
    case args of
        [] ->
            Ok [ "--help" ]

        "--test" :: _ ->
            Err "Run counter --test locally. It needs the filesystem and a shell."

        action :: key :: rest ->
            if not (validName key) then
                Err "Use letters, digits, underscores or hyphens in names, up to 32 characters."

            else
                case rest of
                    [] ->
                        Ok args

                    [ value ] ->
                        if action == "destroy" && List.member value [ "-f", "--force" ] then
                            Ok args

                        else if List.member action [ "create", "set" ] then
                            -- Let the shared CLI produce its own diagnostic for non-numbers.
                            case String.toFloat value of
                                Nothing ->
                                    if String.all Char.isAlpha value then
                                        Ok args

                                    else
                                        Err "Use a decimal integer."

                                Just number ->
                                    if abs number <= 999999999 && String.toInt value /= Nothing then
                                        Ok args

                                    else
                                        Err "Use integers from -999999999 to 999999999."

                        else
                            Err "Unexpected argument. Try help."

                    _ ->
                        Err "Too many arguments. Run one command at a time."

        _ ->
            Ok args


start : Action -> Model -> ( Model, Maybe Request )
start action model =
    let
        finish : Feedback -> ( Model, Maybe Request )
        finish feedback =
            ( { model | state = Ready feedback }, Nothing )

        run : Race -> String -> List String -> Bool -> ( Model, Maybe Request )
        run race line args reset =
            if not model.atomic && List.isEmpty args && not reset then
                ( { model | race = race, state = Ready Summary }, Nothing )

            else
                let
                    id : Int
                    id =
                        model.serial + 1
                in
                ( { model | serial = id, state = Running id line race }
                , Just { id = id, writes = race.total, reset = reset, args = args }
                )

        sequence : Race -> String -> ( Model, Maybe Request )
        sequence race line =
            case Race.apply line race of
                Ok updated ->
                    run updated "" [] False

                Err reason ->
                    finish (Problem reason)
    in
    if not (canRun model) then
        ( model, Nothing )

    else
        case action of
            Preset input ->
                sequence Race.empty input

            Submit input ->
                if String.length input > 96 || not (String.all (\c -> c >= ' ' && c <= '~') input) then
                    finish (Problem "Enter up to 96 printable ASCII characters.")

                else
                    let
                        line : String
                        line =
                            String.trim input
                    in
                    case String.words line of
                        program :: args ->
                            if List.member program [ "counter", "fs-counter" ] then
                                if not model.lua then
                                    finish (Problem "Lua could not start. Run counter locally.")

                                else
                                    case validate args of
                                        Ok checked ->
                                            run model.race line checked False

                                        Err error ->
                                            finish (Problem error)

                            else
                                case String.toLower line of
                                    "reset" ->
                                        run Race.empty "" [] True

                                    "help" ->
                                        finish Instructions

                                    _ ->
                                        sequence model.race line

                        [] ->
                            finish (Problem "Enter a command or try help.")


result : Int -> Decode.Decoder (Result String Output)
result expected =
    Decode.field "tag" Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "failure" ->
                        Decode.succeed (Err "Counter execution failed. Reset and try again.")

                    "result" ->
                        Decode.map4
                            (\writes code stdout stderr ->
                                if writes == expected && code >= 0 && code <= 2 && String.length stdout + String.length stderr <= 4096 then
                                    Ok (Output code stdout stderr)

                                else
                                    Err "Unexpected counter result. Reset and try again."
                            )
                            (Decode.field "writes" Decode.int)
                            (Decode.field "code" Decode.int)
                            (Decode.field "stdout" Decode.string)
                            (Decode.field "stderr" Decode.string)

                    _ ->
                        Decode.fail "Unexpected message"
            )


malformed : Model -> Model
malformed model =
    { model | state = Ready (Problem "Malformed counter response. Reset and try again.") }


receive : Decode.Value -> Model -> Model
receive value model =
    case model.state of
        Ready _ ->
            model

        Running id line race ->
            case Decode.decodeValue (Decode.field "id" Decode.int) value of
                Err _ ->
                    malformed model

                Ok actual ->
                    if id /= actual then
                        model

                    else
                        case Decode.decodeValue (result race.total) value of
                            Err _ ->
                                malformed model

                            Ok (Err reason) ->
                                { model | state = Ready (Problem reason) }

                            Ok (Ok output) ->
                                if line /= "" then
                                    { model | state = Ready (Completed line output) }

                                else if output == Output 0 "" "" then
                                    { model | race = race, state = Ready Summary }

                                else
                                    malformed model
