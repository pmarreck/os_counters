module Race exposing (Client(..), Race, Step(..), apply, empty, name, next, stepLabel, summary)


type Client
    = A
    | B


type Step
    = Read Client Int
    | Write Client Int


type alias Race =
    { a : Maybe Int
    , b : Maybe Int
    , split : Int
    , total : Int
    , trace : List Step
    }


empty : Race
empty =
    { a = Nothing, b = Nothing, split = 0, total = 0, trace = [] }


name : Client -> String
name client =
    case client of
        A ->
            "A"

        B ->
            "B"


held : Client -> Race -> Maybe Int
held client race =
    case client of
        A ->
            race.a

        B ->
            race.b


next : Client -> Race -> Maybe Step
next client race =
    case held client race of
        Just value ->
            Just (Write client (value + 1))

        Nothing ->
            -- Every pending read reserves one of the six writes.
            if race.total + List.length (List.filterMap identity [ race.a, race.b ]) < 6 then
                Just (Read client race.split)

            else
                Nothing


advance : Step -> Race -> Race
advance step race =
    let
        store : Client -> Maybe Int -> Race -> Race
        store client value state =
            case client of
                A ->
                    { state | a = value }

                B ->
                    { state | b = value }

        traced : Race
        traced =
            { race | trace = race.trace ++ [ step ] }
    in
    case step of
        Read client value ->
            store client (Just value) traced

        Write client value ->
            store client Nothing { traced | split = value, total = traced.total + 1 }


apply : String -> Race -> Result String Race
apply input race =
    let
        step : Client -> Race -> Result String Race
        step client current =
            case next client current of
                Nothing ->
                    Err "Six increments maximum. Finish a pending write or reset."

                Just action ->
                    Ok (advance action current)

        consume : Char -> Result String Race -> Result String Race
        consume char state =
            case char of
                'A' ->
                    Result.andThen (step A) state

                'B' ->
                    Result.andThen (step B) state

                _ ->
                    Err "Use A or B, or type help for commands."
    in
    case String.toUpper (String.replace " " "" input) of
        "" ->
            Err "Enter a sequence or a counter command."

        sequence ->
            String.foldl consume (Ok race) sequence


stepLabel : Step -> String
stepLabel step =
    case step of
        Read client value ->
            name client ++ " read " ++ String.fromInt value

        Write client value ->
            name client ++ " set " ++ String.fromInt value


summary : Race -> String
summary race =
    if List.isEmpty race.trace then
        "Choose a client to begin."

    else
        let
            pending : Client -> Maybe String
            pending client =
                Maybe.map (Read client >> stepLabel) (held client race)

            outcome : String
            outcome =
                case race.total - race.split of
                    0 ->
                        "No updates lost."

                    1 ->
                        "1 update lost."

                    n ->
                        String.fromInt n ++ " updates lost."
        in
        if race.total == 6 then
            outcome ++ " Reset to try again."

        else
            String.join " " (outcome :: List.filterMap pending [ A, B ])
